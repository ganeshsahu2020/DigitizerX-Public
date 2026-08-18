using System;
using System.Globalization;
using System.Threading.Tasks;
using DigitizerX.Gateway.Core.Abstractions;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace DigitizerX.Gateway.Api.Services
{
    public sealed class EnvironmentDeviationPdfService : IEnvironmentDeviationPdfService
    {
        private readonly IEnvironmentDeviationReportService _reportService;

        public EnvironmentDeviationPdfService(
            IEnvironmentDeviationReportService reportService
        )
        {
            _reportService = reportService;
        }

        public async Task<EnvironmentDeviationPdfResult?> GeneratePdfAsync(Guid deviationUid)
        {
            var report = await _reportService.GetDeviationReportAsync(deviationUid);

            if(report == null)
            {
                return null;
            }

            QuestPDF.Settings.License = LicenseType.Community;

            var document = Document.Create((container) =>
            {
                container.Page((page) =>
                {
                    page.Margin(24);
                    page.Size(PageSizes.A4);
                    page.DefaultTextStyle((style) => style.FontSize(10));

                    page.Header().Element((header) => ComposeHeader(header,report));
                    page.Content().Element((content) => ComposeContent(content,report));
                    page.Footer().AlignCenter().Text((text) =>
                    {
                        text.Span("DigitizerX Environmental Deviation Report");
                    });
                });
            });

            var pdfBytes = document.GeneratePdf();

            var safeDeviationNo = string.IsNullOrWhiteSpace(report.DeviationNo)
                ? report.DeviationUid.ToString()
                : report.DeviationNo.Replace("/","-").Replace("\\","-").Replace(" ","-");

            return new EnvironmentDeviationPdfResult
            {
                DeviationUid = deviationUid,
                FileName = $"Deviation-Report-{safeDeviationNo}.pdf",
                ContentType = "application/pdf",
                Content = pdfBytes
            };
        }

        private static void ComposeHeader(
            IContainer container,
            EnvironmentDeviationReportDto report
        )
        {
            container.Column((column) =>
            {
                column.Item().Row((row) =>
                {
                    row.RelativeItem().Column((left) =>
                    {
                        left.Item().Text("DigitizerX").FontSize(18).Bold().FontColor(Colors.Blue.Darken3);
                        left.Item().Text("Environmental Deviation Investigation Report")
                            .FontSize(14)
                            .SemiBold();
                    });

                    row.ConstantItem(180).AlignRight().Column((right) =>
                    {
                        right.Item().Text($"Deviation No: {ValueOrDash(report.DeviationNo)}").SemiBold();
                        right.Item().Text($"Investigation Ref: {ValueOrDash(report.InvestigationRef)}");
                        right.Item().Text($"CAPA Ref: {ValueOrDash(report.CapaRef)}");
                    });
                });

                column.Item().PaddingTop(8).LineHorizontal(1).LineColor(Colors.Grey.Lighten1);
            });
        }

        private static void ComposeContent(
            IContainer container,
            EnvironmentDeviationReportDto report
        )
        {
            container.Column((column) =>
            {
                column.Spacing(10);

                column.Item().Element((c) => ComposeSectionTitle(c,"1. Deviation Summary"));
                column.Item().Element((c) => ComposeKeyValueGrid(c,new (string,string)[]
                {
                    ("Deviation Number",ValueOrDash(report.DeviationNo)),
                    ("Current Status",ValueOrDash(report.CurrentStatus)),
                    ("Workflow Status",ValueOrDash(report.WorkflowStatus)),
                    ("Severity",ValueOrDash(report.Severity)),
                    ("Deviation Type",ValueOrDash(report.DeviationType)),
                    ("Alert Type",ValueOrDash(report.AlertType)),
                    ("Alert Severity",ValueOrDash(report.AlertSeverity)),
                    ("Event UID",report.EventUid?.ToString() ?? "—")
                }));

                column.Item().Element((c) => ComposeSectionTitle(c,"2. Room and Sensor Context"));
                column.Item().Element((c) => ComposeKeyValueGrid(c,new (string,string)[]
                {
                    ("Room ID",ValueOrDash(report.RoomId)),
                    ("Room Name",ValueOrDash(report.RoomName)),
                    ("Sensor ID",ValueOrDash(report.SensorId)),
                    ("Sensor Name",ValueOrDash(report.SensorName)),
                    ("Detected Temperature",FormatDecimal(report.DetectedTemperature,"°C")),
                    ("Detected Humidity",FormatDecimal(report.DetectedHumidity,"%RH")),
                    ("Detected Differential Pressure",FormatDecimal(report.DetectedDifferentialPressure,"Pa"))
                }));

                column.Item().Element((c) => ComposeSectionTitle(c,"3. Timeline"));
                column.Item().Element((c) => ComposeKeyValueGrid(c,new (string,string)[]
                {
                    ("Opened At",FormatDate(report.OpenedAt)),
                    ("Acknowledged At",FormatDate(report.AcknowledgedAt)),
                    ("Normalized At",FormatDate(report.NormalizedAt)),
                    ("Closed At",FormatDate(report.ClosedAt)),
                    ("Opened By Employee ID",ValueOrDash(report.OpenedByEmployeeId)),
                    ("Opened By Name",ValueOrDash(report.OpenedByName)),
                    ("Acknowledged By",ValueOrDash(report.AcknowledgedByEmployeeId)),
                    ("QA Owner",BuildQaOwner(report))
                }));

                column.Item().Element((c) => ComposeSectionTitle(c,"4. Investigation and Containment"));
                column.Item().Element((c) => ComposeTextBlock(c,"Opening Comment",report.OpeningComment));
                column.Item().Element((c) => ComposeTextBlock(c,"Initial Containment Action",report.InitialContainmentAction));
                column.Item().Element((c) => ComposeTextBlock(c,"Impact Assessment",report.ImpactAssessment));
                column.Item().Element((c) => ComposeTextBlock(c,"Investigation Summary",report.InvestigationSummary));
                column.Item().Element((c) => ComposeTextBlock(c,"Root Cause",report.RootCause));

                column.Item().Element((c) => ComposeSectionTitle(c,"5. CAPA"));
                column.Item().Element((c) => ComposeTextBlock(c,"Corrective Action",report.CorrectiveAction));
                column.Item().Element((c) => ComposeTextBlock(c,"Preventive Action",report.PreventiveAction));
                column.Item().Element((c) => ComposeKeyValueGrid(c,new (string,string)[]
                {
                    ("Product Impact",ValueOrDash(report.ProductImpact)),
                    ("Batch Impact",ValueOrDash(report.BatchImpact)),
                    ("Risk Rating",ValueOrDash(report.RiskRating))
                }));

                column.Item().Element((c) => ComposeSectionTitle(c,"6. Closure"));
                column.Item().Element((c) => ComposeTextBlock(c,"Closure Comment",report.ClosureComment));
                column.Item().Element((c) => ComposeTextBlock(c,"Final Closure Note",report.FinalClosureNote));
                column.Item().Element((c) => ComposeTextBlock(c,"Event Message",report.EventMessage));

                column.Item().Element((c) => ComposeSectionTitle(c,"7. AI Draft Executive Summary"));
                column.Item().Element((c) => ComposeTextBlock(c,"AI Summary",report.AiDraftExecutiveSummary));

                column.Item().Element((c) => ComposeSectionTitle(c,"8. AI Draft Root Cause Summary"));
                column.Item().Element((c) => ComposeTextBlock(c,"AI Root Cause Summary",report.AiDraftRootCauseSummary));

                column.Item().Element((c) => ComposeSectionTitle(c,"9. AI Draft Closure Summary"));
                column.Item().Element((c) => ComposeTextBlock(c,"AI Closure Summary",report.AiDraftClosureSummary));

                column.Item().Element((c) => ComposeSectionTitle(c,"10. Audit Trail"));
                column.Item().Element((c) => ComposeAuditTable(c,report));
            });
        }

        private static void ComposeSectionTitle(IContainer container,string title)
        {
            container.PaddingTop(4).PaddingBottom(2).Text(title).FontSize(12).Bold().FontColor(Colors.Blue.Darken2);
        }

        private static void ComposeKeyValueGrid(
            IContainer container,
            (string Label,string Value)[] items
        )
        {
            container.Table((table) =>
            {
                table.ColumnsDefinition((columns) =>
                {
                    columns.RelativeColumn();
                    columns.RelativeColumn();
                    columns.RelativeColumn();
                    columns.RelativeColumn();
                });

                foreach(var item in items)
                {
                    table.Cell().Element(CellStyle).Text(item.Label).SemiBold();
                    table.Cell().Element(CellStyle).Text(item.Value);
                }
            });
        }

        private static void ComposeTextBlock(
            IContainer container,
            string title,
            string? value
        )
        {
            container.Border(1)
                .BorderColor(Colors.Grey.Lighten2)
                .Padding(8)
                .Column((column) =>
                {
                    column.Item().Text(title).SemiBold();
                    column.Item().PaddingTop(3).Text(ValueOrDash(value));
                });
        }

        private static void ComposeAuditTable(
            IContainer container,
            EnvironmentDeviationReportDto report
        )
        {
            if(report.AuditTrail == null || report.AuditTrail.Count == 0)
            {
                container.Border(1)
                    .BorderColor(Colors.Grey.Lighten2)
                    .Padding(8)
                    .Text("No audit trail records found.");
                return;
            }

            container.Table((table) =>
            {
                table.ColumnsDefinition((columns) =>
                {
                    columns.ConstantColumn(95);
                    columns.ConstantColumn(85);
                    columns.ConstantColumn(90);
                    columns.RelativeColumn();
                    columns.ConstantColumn(110);
                });

                table.Header((header) =>
                {
                    header.Cell().Element(HeaderCellStyle).Text("Action");
                    header.Cell().Element(HeaderCellStyle).Text("Scope");
                    header.Cell().Element(HeaderCellStyle).Text("Performed By");
                    header.Cell().Element(HeaderCellStyle).Text("Comment");
                    header.Cell().Element(HeaderCellStyle).Text("Performed At");
                });

                foreach(var item in report.AuditTrail)
                {
                    table.Cell().Element(CellStyle).Text(ValueOrDash(item.ActionType));
                    table.Cell().Element(CellStyle).Text(ValueOrDash(item.ActionScope));
                    table.Cell().Element(CellStyle).Text(
                        !string.IsNullOrWhiteSpace(item.PerformedByEmployeeId)
                            ? item.PerformedByEmployeeId
                            : ValueOrDash(item.PerformedByName)
                    );
                    table.Cell().Element(CellStyle).Text(ValueOrDash(item.Comment));
                    table.Cell().Element(CellStyle).Text(FormatDate(item.PerformedAt));
                }
            });
        }

        private static IContainer HeaderCellStyle(IContainer container)
        {
            return container
                .Border(1)
                .BorderColor(Colors.Grey.Lighten1)
                .Background(Colors.Grey.Lighten3)
                .Padding(5);
        }

        private static IContainer CellStyle(IContainer container)
        {
            return container
                .Border(1)
                .BorderColor(Colors.Grey.Lighten2)
                .Padding(5);
        }

        private static string ValueOrDash(string? value)
        {
            return string.IsNullOrWhiteSpace(value) ? "—" : value.Trim();
        }

        private static string FormatDate(DateTime? value)
        {
            if(!value.HasValue) return "—";
            return value.Value.ToString("yyyy-MM-dd HH:mm:ss",CultureInfo.InvariantCulture);
        }

        private static string FormatDecimal(decimal? value,string unit)
        {
            if(!value.HasValue) return "—";
            return $"{value.Value:0.##} {unit}";
        }

        private static string BuildQaOwner(EnvironmentDeviationReportDto report)
        {
            if(!string.IsNullOrWhiteSpace(report.QaOwnerEmployeeId) && !string.IsNullOrWhiteSpace(report.QaOwnerName))
            {
                return $"{report.QaOwnerEmployeeId} / {report.QaOwnerName}";
            }

            if(!string.IsNullOrWhiteSpace(report.QaOwnerEmployeeId))
            {
                return report.QaOwnerEmployeeId;
            }

            if(!string.IsNullOrWhiteSpace(report.QaOwnerName))
            {
                return report.QaOwnerName;
            }

            return "—";
        }
    }
}