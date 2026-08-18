using DigitizerX.Gateway.Api.Models;
using DigitizerX.Gateway.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers;

[ApiController]
[Route("api/environment/simulator")]
public sealed class EnvironmentSimulatorController:ControllerBase
{
  private readonly EnvironmentSimulatorService _simulatorService;

  public EnvironmentSimulatorController(EnvironmentSimulatorService simulatorService)
  {
    _simulatorService=simulatorService;
  }

  [HttpPost("evaluate-only")]
  public async Task<IActionResult> EvaluateOnly(
    [FromBody] EnvironmentSimulationRequest request,
    CancellationToken cancellationToken
  )
  {
    try{
      var result=await _simulatorService.EvaluateOnlyAsync(request,cancellationToken);
      return Ok(result);
    }
    catch(Exception ex){
      return BadRequest(new {ok=false,message=ex.Message});
    }
  }

  [HttpPost("insert-reading-test")]
  public async Task<IActionResult> InsertReadingTest(
    [FromBody] EnvironmentSimulationRequest request,
    CancellationToken cancellationToken
  )
  {
    try{
      var result=await _simulatorService.InsertReadingTestAsync(request,cancellationToken);
      return Ok(result);
    }
    catch(Exception ex){
      return BadRequest(new {ok=false,message=ex.Message});
    }
  }
}