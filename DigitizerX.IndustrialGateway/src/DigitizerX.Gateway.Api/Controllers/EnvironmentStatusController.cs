using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/environment")]
    public class EnvironmentStatusController : ControllerBase
    {
        private readonly IEnvironmentQueryService _environmentQueryService;

        public EnvironmentStatusController(IEnvironmentQueryService environmentQueryService)
        {
            _environmentQueryService = environmentQueryService;
        }

        [HttpGet("latest-status")]
        public async Task<IActionResult> GetLatestStatus(
            [FromQuery] string? sensorId,
            [FromQuery(Name="roomId")] string[]? roomIds,
            [FromQuery(Name="roomUid")] string[]? roomUids
        )
        {
            List<Guid>? parsedRoomUids = null;

            if(roomUids is not null && roomUids.Length > 0)
            {
                parsedRoomUids = new List<Guid>();

                foreach(var rawRoomUid in roomUids)
                {
                    if(string.IsNullOrWhiteSpace(rawRoomUid))
                    {
                        continue;
                    }

                    if(!Guid.TryParse(rawRoomUid.Trim(),out var parsedRoomUid))
                    {
                        return BadRequest(new
                        {
                            status = "FAILED",
                            error = $"roomUid '{rawRoomUid}' must be a valid UUID."
                        });
                    }

                    parsedRoomUids.Add(parsedRoomUid);
                }

                if(parsedRoomUids.Count == 0)
                {
                    parsedRoomUids = null;
                }
            }

            var normalizedRoomIds =
                roomIds?
                    .Where((id)=>!string.IsNullOrWhiteSpace(id))
                    .Select((id)=>id.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToArray();

            var items = await _environmentQueryService.GetLatestStatusAsync(
                string.IsNullOrWhiteSpace(sensorId) ? null : sensorId.Trim(),
                normalizedRoomIds,
                parsedRoomUids
            );

            return Ok(new
            {
                status = "OK",
                count = items.Count,
                items
            });
        }
    }
}