namespace DigitizerX.Gateway.Api.Models;

public sealed class EnvironmentReadingWriteRequest
{
  public Guid ReadingUid {get;set;}
  public Guid RoomUid {get;set;}
  public Guid SensorUid {get;set;}
  public DateTime ReadingTime {get;set;}
  public decimal Temperature {get;set;}
  public decimal Humidity {get;set;}
  public string Source {get;set;}="manual_simulator";
  public string CaptureMode {get;set;}="manual_adjustment";
  public string EvaluatedStatus {get;set;}="Normal";
  public bool WarningFlag {get;set;}
  public bool AlertFlag {get;set;}
  public bool DeviationFlag {get;set;}
  public string RawPayloadJson {get;set;}="{}";
}