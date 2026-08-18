namespace DigitizerX.Gateway.Api.Models;

public sealed class EnvironmentSimulatorInsertResult
{
  public long ReadingId {get;set;}
  public Guid RoomUid {get;set;}
  public Guid SensorUid {get;set;}
  public string SensorId {get;set;}="";
  public decimal? Temperature {get;set;}
  public decimal? Humidity {get;set;}
  public decimal? DifferentialPressure {get;set;}
  public string DpUnit {get;set;}="Pa";
  public DateTime ReadingTime {get;set;}
  public string Source {get;set;}="manual_simulator";
  public string EvaluatedStatus {get;set;}="Normal";
  public bool DeviationFlag {get;set;}

  public bool WarningFlag {get;set;}
  public bool AlertFlag {get;set;}
  public string AlertType {get;set;}="environment_normal";
  public string AlertSeverity {get;set;}="normal";
  public string EventType {get;set;}="normal";
  public string EventStatus {get;set;}="normal";

  public decimal? ActualValue {get;set;}
  public string ActualUnit {get;set;}="";
  public decimal? LimitValue {get;set;}
  public string LimitUnit {get;set;}="";
  public decimal? DeviationPercent {get;set;}
  public string Message {get;set;}="";
  public string DeviationSeverity {get;set;}="Minor";
}