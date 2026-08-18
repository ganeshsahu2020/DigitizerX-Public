using System;

namespace DigitizerX.Gateway.Api.Dtos
{
    public sealed class EnvironmentDeviationAiDraftRequestDto
    {
        public string? Stage { get; set; }
        public string? EventUid { get; set; }
        public string? DeviationUid { get; set; }
        public string? RoomId { get; set; }
        public string? RoomName { get; set; }
        public string? RoomCategory { get; set; }
        public string? SensorId { get; set; }
        public string? EventType { get; set; }
        public string? EventStatus { get; set; }
        public string? AlertType { get; set; }
        public string? AlertSeverity { get; set; }
        public string? ParameterType { get; set; }
        public decimal? ActualValue { get; set; }
        public string? ActualUnit { get; set; }
        public decimal? LimitValue { get; set; }
        public string? LimitUnit { get; set; }
        public DateTimeOffset? EventStartedAt { get; set; }
        public DateTimeOffset? EventEndedAt { get; set; }
        public int? EventDurationMinutes { get; set; }
        public bool Acknowledged { get; set; }
        public string? AcknowledgedByEmployeeId { get; set; }
        public string? Source { get; set; }
        public string? AssignedDepartment { get; set; }
        public DateOnly? TargetClosureDate { get; set; }
        public string? AdditionalContext { get; set; }
    }
}