using DigitizerX.Gateway.Core.Models;

namespace DigitizerX.Gateway.Core.Abstractions;

public interface IEnvironmentRoomStatusQueryService
{
  Task<EnvironmentRoomStatusDto?> GetRoomStatusAsync(Guid roomUid,CancellationToken cancellationToken=default);
}