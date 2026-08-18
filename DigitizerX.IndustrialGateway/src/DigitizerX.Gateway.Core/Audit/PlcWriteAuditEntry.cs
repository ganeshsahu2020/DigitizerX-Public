using System;

namespace DigitizerX.Gateway.Core.Audit
{
    public class PlcWriteAuditEntry
    {
        public Guid? EquipmentId { get; set; }
        public Guid? IoId { get; set; }

        public string? TagKey { get; set; }
        public string ProtocolMode { get; set; } = "OpcUa";
        public string Address { get; set; } = string.Empty;

        public string? OldValue { get; set; }
        public string? NewValue { get; set; }

        public string? Reason { get; set; }
        public string SourceApp { get; set; } = "DigitizerX MES";
        public string? UserId { get; set; }
        public string? UserName { get; set; }
        public string? ClientHost { get; set; }

        public string Outcome { get; set; } = "SUCCESS"; // SUCCESS / FAILED
        public string? ErrorMessage { get; set; }
        public string? ExtraJson { get; set; }           // for future batch/order info
    }
}
