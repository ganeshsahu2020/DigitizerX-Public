using System;
using System.Data;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DigitizerX.Gateway.Api.Services
{
    public class PostgresWeighingTransactionService : IWeighingTransactionService
    {
        private readonly string _connectionString;

        public PostgresWeighingTransactionService(IConfiguration config)
        {
            _connectionString =
                config.GetConnectionString("AuditDb")
                ?? throw new InvalidOperationException("AuditDb connection string not configured.");
        }

        public async Task SaveAsync(Guid equipmentId,string? batchNo,decimal netWeight,string uom,string? capturedBy)
        {
            await using var conn = new NpgsqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                insert into public.weighing_transactions(
                    id,
                    equipment_id,
                    batch_no,
                    net_weight,
                    uom,
                    captured_at,
                    captured_by
                )
                values(
                    gen_random_uuid(),
                    @equipment_id,
                    @batch_no,
                    @net_weight,
                    @uom,
                    now(),
                    @captured_by
                );";

            await using var cmd = new NpgsqlCommand(sql,conn);
            cmd.Parameters.AddWithValue("equipment_id",equipmentId);
            cmd.Parameters.AddWithValue("batch_no",(object?)batchNo ?? DBNull.Value);
            cmd.Parameters.AddWithValue("net_weight",netWeight);
            cmd.Parameters.AddWithValue("uom",uom);
            cmd.Parameters.AddWithValue("captured_by",(object?)capturedBy ?? DBNull.Value);

            await cmd.ExecuteNonQueryAsync();
        }
    }
}