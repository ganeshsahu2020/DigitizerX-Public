using System;
using System.Threading.Tasks;

namespace DigitizerX.Gateway.Core.Abstractions
{
    public interface IWeighingTransactionService
    {
        Task SaveAsync(Guid equipmentId,string? batchNo,decimal netWeight,string uom,string? capturedBy);
    }
}