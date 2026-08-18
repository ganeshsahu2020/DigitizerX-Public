using System;
using System.Globalization;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using DigitizerX.Gateway.Core.Abstractions;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class BalanceController : ControllerBase
    {
        private readonly IPlcClient _plcClient;
        private readonly IWeighingTransactionService _weighingTransactionService;

        public BalanceController(
            IPlcClient plcClient,
            IWeighingTransactionService weighingTransactionService)
        {
            _plcClient = plcClient;
            _weighingTransactionService = weighingTransactionService;
        }

        [HttpGet("live")]
        public async Task<IActionResult> ReadLive()
        {
            var weight = await _plcClient.ReadAsync("BALANCE_NET_WEIGHT");
            var stable = await _plcClient.ReadAsync("BALANCE_STABLE");
            var status = await _plcClient.ReadAsync("BALANCE_STATUS");

            return Ok(new
            {
                weight,
                stable,
                status
            });
        }

        [HttpPost("capture")]
        public async Task<IActionResult> Capture([FromBody] CaptureRequest request)
        {
            if(request == null || request.EquipmentId == Guid.Empty)
            {
                return BadRequest("EquipmentId is required.");
            }

            var weightObj = await _plcClient.ReadAsync("BALANCE_NET_WEIGHT");
            var stableObj = await _plcClient.ReadAsync("BALANCE_STABLE");

            if(stableObj == null || stableObj.ToString() != "1")
            {
                return BadRequest("Weight not stable.");
            }

            if(weightObj == null || !decimal.TryParse(weightObj.ToString(),NumberStyles.Any,CultureInfo.InvariantCulture,out var netWeight))
            {
                return BadRequest("Invalid weight value.");
            }

            var capturedBy = Request.Headers["X-DX-UserName"].ToString();
            if(string.IsNullOrWhiteSpace(capturedBy))
            {
                capturedBy = "LOCAL_TEST";
            }

            await _weighingTransactionService.SaveAsync(
                request.EquipmentId,
                request.BatchNo,
                netWeight,
                "kg",
                capturedBy
            );

            return Ok(new
            {
                status = "CAPTURED",
                equipmentId = request.EquipmentId,
                batchNo = request.BatchNo,
                weight = netWeight,
                uom = "kg"
            });
        }

        public class CaptureRequest
        {
            public Guid EquipmentId { get; set; }
            public string? BatchNo { get; set; }
        }
    }
}