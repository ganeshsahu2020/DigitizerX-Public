using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/environment/deviation-reports")]
    public sealed class EnvironmentDeviationReportsController : ControllerBase
    {
        private readonly IEnvironmentDeviationReportService _environmentDeviationReportService;
        private readonly IEnvironmentDeviationPdfService _environmentDeviationPdfService;

        public EnvironmentDeviationReportsController(
            IEnvironmentDeviationReportService environmentDeviationReportService,
            IEnvironmentDeviationPdfService environmentDeviationPdfService
        )
        {
            _environmentDeviationReportService = environmentDeviationReportService;
            _environmentDeviationPdfService = environmentDeviationPdfService;
        }

        [HttpGet("{deviationUid:guid}")]
        public async Task<IActionResult> GetByDeviationUid(Guid deviationUid)
        {
            try
            {
                var item = await _environmentDeviationReportService.GetDeviationReportAsync(deviationUid);

                if(item == null)
                {
                    return NotFound(new
                    {
                        status = "FAILED",
                        error = "Deviation report not found."
                    });
                }

                return Ok(new
                {
                    status = "OK",
                    item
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

        [HttpGet("{deviationUid:guid}/pdf")]
        public async Task<IActionResult> GetPdf(Guid deviationUid)
        {
            try
            {
                var result = await _environmentDeviationPdfService.GeneratePdfAsync(deviationUid);

                if(result == null)
                {
                    return NotFound(new
                    {
                        status = "FAILED",
                        error = "Deviation PDF report not found."
                    });
                }

                return File(
                    result.Content,
                    result.ContentType,
                    result.FileName
                );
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