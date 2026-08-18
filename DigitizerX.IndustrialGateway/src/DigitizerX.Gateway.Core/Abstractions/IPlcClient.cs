using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IPlcClient
    {
        Task<object?> ReadAsync(string tag);
        Task WriteAsync(string tag, object value);
    }
}
