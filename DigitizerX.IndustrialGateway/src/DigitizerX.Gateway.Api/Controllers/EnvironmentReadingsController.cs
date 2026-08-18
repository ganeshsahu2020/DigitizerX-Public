using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Api.Dtos;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/environment/readings")]
    public class EnvironmentReadingsController : ControllerBase
    {
        private readonly IEnvironmentReadingService _environmentReadingService;

        public EnvironmentReadingsController(IEnvironmentReadingService environmentReadingService)
        {
            _environmentReadingService = environmentReadingService;
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] EnvironmentReadingRequest request)
        {
            if(request == null)
            {
                return BadRequest("Request body is required.");
            }

            if(string.IsNullOrWhiteSpace(request.SensorId))
            {
                return BadRequest("SensorId is required.");
            }

            if(request.Temperature == null
               && request.Humidity == null
               && request.DifferentialPressure == null)
            {
                return BadRequest("At least one of Temperature, Humidity, or DifferentialPressure is required.");
            }

            try
            {
                var result = await _environmentReadingService.SaveAsync(
                    request.SensorId,
                    request.Temperature,
                    request.Humidity,
                    request.DifferentialPressure,
                    request.DpUnit,
                    request.ReadingTime,
                    request.Source
                );

                return Ok(new
                {
                    status = "OK",
                    readingId = result.ReadingId,
                    roomUid = result.RoomUid,
                    sensorUid = result.SensorUid,
                    sensorId = result.SensorId,
                    temperature = result.Temperature,
                    humidity = result.Humidity,
                    differentialPressure = result.DifferentialPressure,
                    dpUnit = result.DpUnit,
                    readingTime = result.ReadingTime,
                    source = result.Source,
                    evaluatedStatus = result.EvaluatedStatus,
                    deviationFlag = result.DeviationFlag,
                    warningFlag = result.WarningFlag,
                    alertFlag = result.AlertFlag
                });
            }
            catch(InvalidOperationException ex)
            {
                return BadRequest(new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
            catch(Exception ex)
            {
                return StatusCode(500,new
                {
                    status = "FAILED",
                    error = ex.Message
                });
            }
        }
    }
}