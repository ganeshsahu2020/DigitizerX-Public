using System;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IEnvironmentDeviationPdfService
    {
        Task<EnvironmentDeviationPdfResult?> GeneratePdfAsync(Guid deviationUid);
    }

    public sealed class EnvironmentDeviationPdfResult
    {
        public Guid DeviationUid { get; set; }
        public string FileName { get; set; } = "environment-deviation-report.pdf";
        public string ContentType { get; set; } = "application/pdf";
        public byte[] Content { get; set; } = Array.Empty<byte>();
    }
}