using System.Collections.Concurrent;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;

namespace DigitizerX.Gateway.Core.Services
{
    /// <summary>
    /// Temporary stub PLC client for DigitizerX.
    /// - No real OPC connection yet.
    /// - Stores tag values in memory so read/write + audit flow can be tested.
    /// </summary>
    public class OpcUaPlcClient : IPlcClient
    {
        private readonly string _endpointUrl;

        // Simple in-memory storage of tag values
        private static readonly ConcurrentDictionary<string,object?> _tagStore = new();

        public OpcUaPlcClient(string endpointUrl)
        {
            _endpointUrl = endpointUrl;
        }

        public Task<object?> ReadAsync(string tag)
        {
            _tagStore.TryGetValue(tag,out var value);

            // default 0 if never written
            return Task.FromResult(value ?? (object?)0);
        }

        public Task WriteAsync(string tag,object value)
        {
            _tagStore[tag] = value;
            return Task.CompletedTask;
        }
    }
}
