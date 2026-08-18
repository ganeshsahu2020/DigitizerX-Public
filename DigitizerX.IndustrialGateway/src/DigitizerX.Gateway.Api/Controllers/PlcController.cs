using System;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using DigitizerX.Gateway.Core.Audit;
using Microsoft.AspNetCore.Mvc;

namespace DigitizerX.Gateway.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PlcController : ControllerBase
    {
        private readonly IPlcClient _plcClient;
        private readonly IAuditLogService _audit;

        public PlcController(IPlcClient plcClient,IAuditLogService audit)
        {
            _plcClient = plcClient;
            _audit = audit;
        }

        [HttpGet("read")]
        public async Task<IActionResult> Read([FromQuery] string tag)
        {
            if(string.IsNullOrWhiteSpace(tag))
                return BadRequest("tag is required.");

            var value = await _plcClient.ReadAsync(tag);
            return Ok(new {tag,value});
        }

        public class WriteRequest
        {
            public string Tag { get; set; } = string.Empty;
            public object? Value { get; set; }

            public Guid? EquipmentId { get; set; }
            public Guid? IoId { get; set; }
            public string? TagKey { get; set; }
            public string? Reason { get; set; }
        }

        [HttpPost("write")]
        public async Task<IActionResult> Write([FromBody] WriteRequest request)
        {
            // Basic validation
            if(request == null || string.IsNullOrWhiteSpace(request.Tag) || request.Value == null)
                return BadRequest("Tag and Value are required.");

            // Optional headers for audit
            var userId = Request.Headers["X-DX-UserId"].ToString();
            var userName = Request.Headers["X-DX-UserName"].ToString();
            var clientHost = HttpContext.Connection.RemoteIpAddress?.ToString();

            string? oldValueStr = null;
            string? newValueStr = request.Value?.ToString();
            string outcome = "SUCCESS";
            string? errorMessage = null;

            try
            {
                // Read current value (if available) for audit trail
                var current = await _plcClient.ReadAsync(request.Tag);
                if(current != null)
                    oldValueStr = current.ToString();

                // Perform the actual write
                await _plcClient.WriteAsync(request.Tag,request.Value!);
            }
            catch(Exception ex)
            {
                outcome = "FAILED";
                errorMessage = ex.Message;
            }

            var entry = new PlcWriteAuditEntry
            {
                EquipmentId = request.EquipmentId,
                IoId = request.IoId,

                // If TagKey is not provided, fall back to the Tag itself
                TagKey = string.IsNullOrWhiteSpace(request.TagKey) ? request.Tag : request.TagKey,

                ProtocolMode = "OpcUa",
                Address = request.Tag,

                OldValue = oldValueStr,
                NewValue = newValueStr,
                Reason = request.Reason,

                UserId = string.IsNullOrWhiteSpace(userId) ? null : userId,
                UserName = string.IsNullOrWhiteSpace(userName) ? null : userName,
                ClientHost = clientHost,

                Outcome = outcome,
                ErrorMessage = errorMessage,
                ExtraJson = null
            };

            try
            {
                await _audit.LogPlcWriteAsync(entry);
            }
            catch(Exception ex)
            {
                Console.WriteLine($"Audit log failed: {ex.Message}");
            }

            if(outcome == "FAILED")
                return StatusCode(500,new {status="FAILED",error=errorMessage});

            return Ok(new {status="OK",tag=request.Tag});
        }
    }
}
