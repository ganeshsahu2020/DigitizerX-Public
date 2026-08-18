using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Audit;
using Npgsql;
using Microsoft.Extensions.Configuration;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresAuditLogService : IAuditLogService
    {
        private readonly string _connectionString;

        public PostgresAuditLogService(IConfiguration config)
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? config["Gateway:Postgres:ConnectionString"]
                ?? throw new InvalidOperationException("Postgres connection string not configured");
        }

        public async Task LogPlcWriteAsync(PlcWriteAuditEntry entry)
        {
            if(entry == null)
                throw new ArgumentNullException(nameof(entry));

            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                insert into public.equipment_io_audit_log (
                    audit_id,
                    occurred_at,
                    equipment_id,
                    io_id,
                    tag_key,
                    protocol_mode,
                    address,
                    old_value,
                    new_value,
                    reason,
                    source_app,
                    user_id,
                    user_name,
                    client_host,
                    outcome,
                    error_message,
                    extra_json
                )
                values (
                    gen_random_uuid(),
                    now(),
                    @equipment_id,
                    @io_id,
                    @tag_key,
                    @protocol_mode,
                    @address,
                    @old_value,
                    @new_value,
                    @reason,
                    @source_app,
                    @user_id,
                    @user_name,
                    @client_host,
                    @outcome,
                    @error_message,
                    @extra_json
                );";

            await using var cmd = new NpgsqlCommand(sql,conn)
            {
                CommandTimeout = 30
            };

            cmd.Parameters.AddWithValue("equipment_id",(object?)entry.EquipmentId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("io_id",(object?)entry.IoId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("tag_key",(object?)entry.TagKey ?? DBNull.Value);
            cmd.Parameters.AddWithValue("protocol_mode",(object?)entry.ProtocolMode ?? DBNull.Value);
            cmd.Parameters.AddWithValue("address",(object?)entry.Address ?? DBNull.Value);
            cmd.Parameters.AddWithValue("old_value",(object?)entry.OldValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("new_value",(object?)entry.NewValue ?? DBNull.Value);
            cmd.Parameters.AddWithValue("reason",(object?)entry.Reason ?? DBNull.Value);
            cmd.Parameters.AddWithValue("source_app",(object?)entry.SourceApp ?? DBNull.Value);
            cmd.Parameters.AddWithValue("user_id",(object?)entry.UserId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("user_name",(object?)entry.UserName ?? DBNull.Value);
            cmd.Parameters.AddWithValue("client_host",(object?)entry.ClientHost ?? DBNull.Value);
            cmd.Parameters.AddWithValue("outcome",(object?)entry.Outcome ?? DBNull.Value);
            cmd.Parameters.AddWithValue("error_message",(object?)entry.ErrorMessage ?? DBNull.Value);
            cmd.Parameters.AddWithValue("extra_json",(object?)entry.ExtraJson ?? DBNull.Value);

            await cmd.ExecuteNonQueryAsync();
        }
    }
}