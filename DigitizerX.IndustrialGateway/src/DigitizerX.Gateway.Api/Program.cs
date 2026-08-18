using System;
using System.Linq;
using System.Net.Http.Headers;
using DigitizerX.Gateway.Core.Abstractions;
using DigitizerX.Gateway.Core.Audit;
using DigitizerX.Gateway.Core.Services;
using DigitizerX.Gateway.Api.Services;
using DigitizerX.Gateway.Api.Models;
using Npgsql;

var builder=WebApplication.CreateBuilder(args);

const string DigitizerXCorsPolicy="DigitizerXCors";

var configuredOrigins=builder.Configuration
    .GetSection("AllowedOrigins")
    .Get<string[]>()??Array.Empty<string>();

var requiredOrigins=new[]
{
    "https://app.digitizerx.space",
    "http://localhost:5173",
    "http://localhost:5175"
};

var allowedOrigins=configuredOrigins
    .Concat(requiredOrigins)
    .Where((origin)=>!string.IsNullOrWhiteSpace(origin))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors((options)=>
{
    options.AddPolicy(DigitizerXCorsPolicy,(policy)=>
    {
        policy
            .WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var opcEndpoint=builder.Configuration["Plc:OpcUa:EndpointUrl"]
    ??"opc.tcp://127.0.0.1:4840";

builder.Services.AddSingleton<IPlcClient>(_=>new OpcUaPlcClient(opcEndpoint));

_=builder.Configuration.GetConnectionString("AuditDb")
    ??throw new InvalidOperationException("AuditDb connection string missing.");

builder.Services.AddSingleton<IAuditLogService,PostgresAuditLogService>();
builder.Services.AddSingleton<IWeighingTransactionService,PostgresWeighingTransactionService>();

builder.Services.AddSingleton<IEnvironmentReadingService,PostgresEnvironmentReadingService>();
builder.Services.AddSingleton<IEnvironmentQueryService,PostgresEnvironmentQueryService>();
builder.Services.AddSingleton<IEnvironmentRoomStatusQueryService,PostgresEnvironmentRoomStatusQueryService>();

builder.Services.AddSingleton<IEnvironmentEventLogService,PostgresEnvironmentEventLogService>();
builder.Services.AddSingleton<IEnvironmentEventQueryService,PostgresEnvironmentEventQueryService>();
builder.Services.AddSingleton<IEnvironmentEventAcknowledgeService,PostgresEnvironmentEventAcknowledgeService>();
builder.Services.AddSingleton<IEnvironmentEventCommandService,PostgresEnvironmentEventCommandService>();

builder.Services.AddSingleton<IEnvironmentDeviationQueryService,PostgresEnvironmentDeviationQueryService>();
builder.Services.AddSingleton<IEnvironmentDeviationCommandService,PostgresEnvironmentDeviationCommandService>();
builder.Services.AddSingleton<IEnvironmentDeviationReportService,PostgresEnvironmentDeviationReportService>();

builder.Services.AddHttpClient("OpenAI",(sp,client)=>
{
    var configuration=sp.GetRequiredService<IConfiguration>();
    var apiKey=
        configuration["OpenAI:ApiKey"]??
        Environment.GetEnvironmentVariable("OPENAI_API_KEY");

    if(string.IsNullOrWhiteSpace(apiKey))
    {
        throw new InvalidOperationException(
            "OpenAI API key is missing. Set OpenAI:ApiKey or OPENAI_API_KEY."
        );
    }

    client.BaseAddress=new Uri("https://api.openai.com/v1/");
    client.DefaultRequestHeaders.Authorization=
        new AuthenticationHeaderValue("Bearer",apiKey);
});

builder.Services.AddScoped<IEnvironmentDeviationPdfService,EnvironmentDeviationPdfService>();
builder.Services.AddScoped<IEnvironmentDeviationAiDraftService,EnvironmentDeviationAiDraftService>();

builder.Services.AddScoped<EnvironmentRuleEvaluator>();
builder.Services.AddScoped<EnvironmentSimulatorService>();

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app=builder.Build();

app.UseSwagger();
app.UseSwaggerUI();

app.UseRouting();
app.UseCors(DigitizerXCorsPolicy);

app.MapGet("/health",()=>Results.Ok(new
{
    status="ok",
    service="digitizerx-api",
    environment=app.Environment.EnvironmentName,
    allowedOrigins
}));

app.MapGet("/debug/db-check",async (IConfiguration configuration)=>
{
    var connectionString=configuration.GetConnectionString("AuditDb");

    try
    {
        await using var conn=new NpgsqlConnection(connectionString);
        await conn.OpenAsync();

        await using var cmd=new NpgsqlCommand("select now()",conn);
        var result=await cmd.ExecuteScalarAsync();

        return Results.Ok(new
        {
            ok=true,
            serverTime=result
        });
    }
    catch(Exception ex)
    {
        return Results.Problem(ex.ToString());
    }
});

app.MapControllers();

var auditDb=app.Configuration.GetConnectionString("AuditDb");
Console.WriteLine($"[CONFIG ACTIVE] {auditDb}");

app.Run();