import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  Table,
  Card,
  Typography,
  Space,
  Input,
  Select,
  Tag,
  Button,
  Divider,
} from "antd";

import supabase from "../utils/supabaseClient";

const { Title, Text } = Typography;

function money(v, currency = "INR") {
  if (v == null || Number.isNaN(v)) return "—";
  return `${currency} ${Number(v).toFixed(4)}`;
}

function num(v, d = 4) {
  if (v == null || Number.isNaN(v)) return "—";
  return Number(v).toFixed(d);
}

export default function BomCostViewer() {
  const [summary, setSummary] = useState([]);
  const [sumLoading, setSumLoading] = useState(true);
  const [sumErr, setSumErr] = useState(null);

  const [sku, setSku] = useState("");
  const [rollup, setRollup] = useState(null);
  const [lines, setLines] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState(null);

  const [filter, setFilter] = useState("");

  // -------- fetch rollup (all SKUs) ----------
  const fetchSummary = useCallback(async () => {
    setSumLoading(true);
    setSumErr(null);
    try {
      const { data, error } = await supabase
        .from("v_bom_rollup")
        .select("product_id, sku, product_name, bom_lines, bom_cost")
        .order("sku", { ascending: true });

      if (error) throw error;
      setSummary(data || []);
      // preselect first result if none chosen
      if (!sku && data?.length) setSku(data[0].sku);
    } catch (e) {
      setSumErr(e.message || String(e));
    } finally {
      setSumLoading(false);
    }
  }, [sku]);

  // -------- fetch detail for selected SKU ----------
  const fetchDetail = useCallback(
    async (selSku) => {
      if (!selSku) return;
      setDetailLoading(true);
      setDetailErr(null);
      try {
        const [{ data: linesData, error: e1 }, { data: roll, error: e2 }] =
          await Promise.all([
            supabase
              .from("v_bom_lines")
              .select(
                "material_code, material_name, qty, bom_unit, overage_pct, qty_with_overage, price, price_uom, currency, extended_cost, vendor_id, effective_from"
              )
              .eq("sku", selSku)
              .order("material_code", { ascending: true }),
            supabase
              .from("v_bom_rollup")
              .select("sku, product_name, bom_lines, bom_cost")
              .eq("sku", selSku)
              .single(),
          ]);
        if (e1) throw e1;
        if (e2) throw e2;
        setLines(linesData || []);
        setRollup(roll || null);
      } catch (e) {
        setDetailErr(e.message || String(e));
      } finally {
        setDetailLoading(false);
      }
    },
    [setLines, setRollup]
  );

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (sku) fetchDetail(sku);
  }, [sku, fetchDetail]);

  // -------- derived ----------
  const missingPriceCount = useMemo(
    () => (lines || []).filter((r) => r.price == null).length,
    [lines]
  );

  const filteredSummary = useMemo(() => {
    const q = (filter || "").toLowerCase();
    if (!q) return summary;
    return summary.filter(
      (r) =>
        r.sku.toLowerCase().includes(q) ||
        (r.product_name || "").toLowerCase().includes(q)
    );
  }, [summary, filter]);

  // -------- export CSV ----------
  const exportCsv = () => {
    if (!lines?.length) return;
    const headers = [
      "material_code",
      "material_name",
      "qty",
      "bom_unit",
      "overage_pct",
      "qty_with_overage",
      "price",
      "price_uom",
      "currency",
      "extended_cost",
      "vendor_id",
      "effective_from",
    ];
    const rows = lines.map((r) =>
      [
        r.material_code,
        r.material_name,
        r.qty,
        r.bom_unit,
        r.overage_pct,
        r.qty_with_overage,
        r.price,
        r.price_uom,
        r.currency,
        r.extended_cost,
        r.vendor_id,
        r.effective_from,
      ]
        .map((v) => (v == null ? "" : String(v).replaceAll('"', '""')))
        .map((v) => `"${v}"`)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sku || "bom"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // -------- columns ----------
  const summaryCols = [
    {
      title: "SKU",
      dataIndex: "sku",
      key: "sku",
      render: (v) => (
        <Button type="link" onClick={() => setSku(v)}>
          {v}
        </Button>
      ),
    },
    {
      title: "Product",
      dataIndex: "product_name",
      key: "product_name",
      ellipsis: true,
    },
    {
      title: "BOM Lines",
      dataIndex: "bom_lines",
      key: "bom_lines",
      width: 110,
      align: "right",
    },
    {
      title: "BOM Cost",
      dataIndex: "bom_cost",
      key: "bom_cost",
      width: 150,
      align: "right",
      render: (v) => money(v),
    },
  ];

  const lineCols = [
    { title: "Material Code", dataIndex: "material_code", key: "material_code" },
    { title: "Material Name", dataIndex: "material_name", key: "material_name", ellipsis: true },
    {
      title: "Qty",
      key: "qty",
      align: "right",
      render: (_, r) => (
        <span>
          {num(r.qty, 6)} <Text type="secondary">{r.bom_unit}</Text>
        </span>
      ),
    },
    {
      title: "Overage %",
      dataIndex: "overage_pct",
      key: "overage_pct",
      width: 110,
      align: "right",
      render: (v) => num(v || 0, 2),
    },
    {
      title: "Qty (With Overage)",
      key: "qty_with_overage",
      align: "right",
      render: (_, r) => (
        <span>
          {num(r.qty_with_overage, 6)} <Text type="secondary">{r.bom_unit}</Text>
        </span>
      ),
    },
    {
      title: "Unit Price",
      key: "price",
      align: "right",
      render: (_, r) =>
        r.price == null ? (
          <Tag color="orange">No Price</Tag>
        ) : (
          <span>
            {money(r.price, r.currency)}{" "}
            <Text type="secondary">/{r.price_uom || r.bom_unit}</Text>
          </span>
        ),
    },
    {
      title: "Extended Cost",
      dataIndex: "extended_cost",
      key: "extended_cost",
      align: "right",
      render: (v, r) =>
        r.price == null ? <Text type="secondary">—</Text> : money(v, r.currency),
    },
  ];

  return (
    <div className="p-4 md:p-6 space-y-16">
      {/* ===== Rollup ===== */}
      <Card
        title={
          <Space direction="vertical" size={2}>
            <Title level={4} style={{ margin: 0 }}>
              BOM Rollup (All SKUs)
            </Title>
            <Text type="secondary">
              Click a SKU to view detailed BOM lines with cost.
            </Text>
          </Space>
        }
        extra={
          <Space>
            <Input
              placeholder="Filter by SKU or Product"
              allowClear
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ width: 280 }}
            />
            <Button onClick={fetchSummary}>Reload</Button>
          </Space>
        }
      >
        <Table
          rowKey={(r) => r.product_id}
          loading={sumLoading}
          dataSource={filteredSummary}
          columns={summaryCols}
          size="small"
          pagination={{ pageSize: 10, showSizeChanger: true }}
        />
        {sumErr && (
          <Text type="danger" style={{ marginTop: 8, display: "block" }}>
            {sumErr}
          </Text>
        )}
      </Card>

      {/* ===== Detail ===== */}
      <Card
        title={
          <Space direction="vertical" size={0}>
            <Title level={4} style={{ margin: 0 }}>
              BOM Details
            </Title>
            <Text type="secondary">
              Priced lines reflect the most recent active entry in
              <code> material_prices </code>.
            </Text>
          </Space>
        }
        extra={
          <Space wrap>
            <Select
              showSearch
              placeholder="Select SKU"
              style={{ minWidth: 260 }}
              value={sku || undefined}
              onChange={(v) => setSku(v)}
              options={summary.map((r) => ({
                value: r.sku,
                label: `${r.sku} — ${r.product_name}`,
              }))}
              filterOption={(input, opt) =>
                (opt?.label ?? "").toLowerCase().includes(input.toLowerCase())
              }
            />
            <Button onClick={() => fetchDetail(sku)} disabled={!sku}>
              Reload
            </Button>
            <Button onClick={exportCsv} disabled={!lines?.length}>
              Export CSV
            </Button>
          </Space>
        }
      >
        <Space direction="vertical" size={8} style={{ marginBottom: 12 }}>
          <Space size="large" wrap>
            <Text>
              <b>SKU:</b> {rollup?.sku || "—"}
            </Text>
            <Text>
              <b>Product:</b> {rollup?.product_name || "—"}
            </Text>
            <Text>
              <b>BOM Lines:</b> {rollup?.bom_lines ?? "—"}
            </Text>
            <Text>
              <b>Total BOM Cost:</b> {money(rollup?.bom_cost)}
            </Text>
            {missingPriceCount > 0 && (
              <Tag color="orange">
                {missingPriceCount} line{missingPriceCount > 1 ? "s" : ""} with no price
              </Tag>
            )}
          </Space>
        </Space>

        <Table
          rowKey={(r) => r.material_code}
          loading={detailLoading}
          dataSource={lines}
          columns={lineCols}
          size="small"
          pagination={{ pageSize: 10, showSizeChanger: true }}
          rowClassName={(r) => (r.price == null ? "bg-amber-50" : "")}
        />
        {detailErr && (
          <Text type="danger" style={{ marginTop: 8, display: "block" }}>
            {detailErr}
          </Text>
        )}

        <Divider />
        <Text type="secondary">
          Tip: If some materials show <b>No Price</b>, add an active row in{" "}
          <code>material_prices</code> (status = <code>Active</code>,{" "}
          <code>effective_to</code> null or in the future). Re-open this page to
          see the updated cost.
        </Text>
      </Card>
    </div>
  );
}
