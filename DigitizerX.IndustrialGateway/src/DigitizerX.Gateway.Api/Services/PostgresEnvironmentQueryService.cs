using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;
using NpgsqlTypes;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresEnvironmentQueryService : IEnvironmentQueryService
    {
        private readonly string _connectionString;

        public PostgresEnvironmentQueryService(IConfiguration config)
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string not configured.");
        }

        public async Task<IReadOnlyList<EnvironmentLatestStatusDto>> GetLatestStatusAsync(
            string? sensorId,
            IReadOnlyCollection<string>? roomIds,
            IReadOnlyCollection<Guid>? roomUids
        )
        {
            var items = new List<EnvironmentLatestStatusDto>();

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            var sql = new StringBuilder(@"
                select
                    v.id,
                    v.room_uid,
                    rm.room_id,
                    rm.room_name,
                    v.sensor_uid,
                    v.sensor_id,
                    v.sensor_name,
                    v.sensor_type,
                    v.temperature,
                    v.humidity,
                    v.differential_pressure,
                    coalesce(sm.dp_unit,'Pa') as dp_unit,
                    v.reading_time,
                    v.source,
                    v.evaluated_status,
                    v.deviation_flag,
                    null::text as alert_type,
                    null::text as alert_severity,
                    v.created_at
                from public.vw_environment_latest_status v
                left join public.room_master rm
                    on rm.id = v.room_uid
                left join public.sensor_master sm
                    on sm.id = v.sensor_uid
                where 1 = 1
            ");

            await using var cmd = new NpgsqlCommand();
            cmd.Connection = conn;

            if (!string.IsNullOrWhiteSpace(sensorId))
            {
                sql.Append(" and v.sensor_id = @sensor_id");
                cmd.Parameters.AddWithValue("sensor_id", sensorId.Trim());
            }

            if (roomIds is not null && roomIds.Count > 0)
            {
                sql.Append(" and rm.room_id = any(@room_ids)");

                var roomIdsArray = roomIds is string[] directRoomIds
                    ? directRoomIds
                    : new List<string>(roomIds).ToArray();

                cmd.Parameters.Add(
                    new NpgsqlParameter<string[]>("room_ids", roomIdsArray)
                    {
                        NpgsqlDbType = NpgsqlDbType.Array | NpgsqlDbType.Text
                    }
                );
            }

            if (roomUids is not null && roomUids.Count > 0)
            {
                sql.Append(" and v.room_uid = any(@room_uids)");

                var roomUidsArray = roomUids is Guid[] directRoomUids
                    ? directRoomUids
                    : new List<Guid>(roomUids).ToArray();

                cmd.Parameters.Add(
                    new NpgsqlParameter<Guid[]>("room_uids", roomUidsArray)
                    {
                        NpgsqlDbType = NpgsqlDbType.Array | NpgsqlDbType.Uuid
                    }
                );
            }

            sql.Append(" order by v.sensor_id;");
            cmd.CommandText = sql.ToString();

            await using var reader = await cmd.ExecuteReaderAsync();

            while (await reader.ReadAsync())
            {
                var evaluatedStatus = reader.IsDBNull(13) ? null : reader.GetString(13);

                bool warningFlag = false;
                bool alertFlag = false;

                if (!string.IsNullOrEmpty(evaluatedStatus))
                {
                    var status = evaluatedStatus.ToLowerInvariant();

                    if (status == "warning")
                        warningFlag = true;

                    if (status == "alert" || status == "critical")
                        alertFlag = true;
                }

                items.Add(new EnvironmentLatestStatusDto
                {
                    Id = reader.GetInt64(0),
                    RoomUid = reader.GetGuid(1),
                    RoomId = reader.IsDBNull(2) ? string.Empty : reader.GetString(2),
                    RoomName = reader.IsDBNull(3) ? string.Empty : reader.GetString(3),

                    SensorUid = reader.GetGuid(4),
                    SensorId = reader.IsDBNull(5) ? string.Empty : reader.GetString(5),
                    SensorName = reader.IsDBNull(6) ? string.Empty : reader.GetString(6),
                    SensorType = reader.IsDBNull(7) ? string.Empty : reader.GetString(7),

                    Temperature = reader.IsDBNull(8) ? (decimal?)null : reader.GetDecimal(8),
                    Humidity = reader.IsDBNull(9) ? (decimal?)null : reader.GetDecimal(9),
                    DifferentialPressure = reader.IsDBNull(10) ? (decimal?)null : reader.GetDecimal(10),

                    DpUnit = reader.IsDBNull(11) ? "Pa" : reader.GetString(11),

                    ReadingTime = reader.GetDateTime(12),
                    Source = reader.IsDBNull(13) ? string.Empty : reader.GetString(13),

                    EvaluatedStatus = evaluatedStatus,
                    DeviationFlag = !reader.IsDBNull(15) && reader.GetBoolean(15),

                    WarningFlag = warningFlag,
                    AlertFlag = alertFlag,

                    AlertType = null,
                    AlertSeverity = null,

                    CreatedAt = reader.GetDateTime(18)
                });
            }

            return items;
        }
    }
}