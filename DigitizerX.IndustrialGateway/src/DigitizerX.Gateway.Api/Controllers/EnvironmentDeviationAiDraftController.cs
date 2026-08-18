using System.Threading;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/environment/deviation-ai-draft")]
    public sealed class EnvironmentDeviationAiDraftController : ControllerBase
    {
        private readonly IEnvironmentDeviationAiDraftService _aiDraftService;

        public EnvironmentDeviationAiDraftController(
            IEnvironmentDeviationAiDraftService aiDraftService
        )
        {
            _aiDraftService = aiDraftService;
        }

        [HttpPost("generate")]
        public async Task<IActionResult> Generate(
            [FromBody] EnvironmentDeviationAiDraftRequest request,
            CancellationToken cancellationToken
        )
        {
            if(request == null)
            {
                return BadRequest(new
                {
                    error = "Request body is required."
                });
            }

            if(string.IsNullOrWhiteSpace(request.Stage))
            {
                return BadRequest(new
                {
                    error = "Stage is required."
                });
            }

            if(string.IsNullOrWhiteSpace(request.DeviationUid))
            {
                return BadRequest(new
                {
                    error = "DeviationUid is required for grounded AI draft generation."
                });
            }

            var result = await _aiDraftService.GenerateDraftAsync(request,cancellationToken);

            return Ok(result);
        }
    }
}