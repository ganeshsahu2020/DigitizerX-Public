FROM mcr.microsoft.com/dotnet/sdk:10.0-preview AS build
WORKDIR /src

COPY DigitizerX.Gateway.Core ./DigitizerX.Gateway.Core
COPY DigitizerX.Gateway.Api ./DigitizerX.Gateway.Api

WORKDIR /src/DigitizerX.Gateway.Api
RUN dotnet restore "DigitizerX.Gateway.Api.csproj"
RUN dotnet publish "DigitizerX.Gateway.Api.csproj" -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0-preview AS final
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:10000
EXPOSE 10000

COPY --from=build /app/publish .
ENTRYPOINT ["dotnet","DigitizerX.Gateway.Api.dll"]
