namespace DigitizerX.Gateway.Api.Models;

public sealed class EnvironmentSimulationRequest
{
  public Guid RoomUid {get;set;}
  public decimal TemperatureDelta {get;set;}
  public decimal HumidityDelta {get;set;}
  public decimal DifferentialPressureDelta {get;set;}
  public bool ResetToNormal {get;set;}
  public string Comment {get;set;}="";
}