using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Audit
{
    public interface IAuditLogService
    {
        Task LogPlcWriteAsync(PlcWriteAuditEntry entry);
    }
}
