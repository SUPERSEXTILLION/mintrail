import { useState } from "react";
import KpiCard from "../components/KpiCard";
import { Badge, Button, Card, Checkbox, PageHeader, SegmentedControl, Select, Switch, TextInput } from "../components/kit";

export default function DevKitPage() {
  const [seg, setSeg] = useState<"7d" | "1M" | "1Y">("1M");
  const [sel, setSel] = useState("savings");
  const [sw, setSw] = useState(true);
  const [chk, setChk] = useState(true);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <PageHeader title="Kosh Design Kit" subtitle="Radix UI primitives styled exclusively with tokens.css" />
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Sample Net Worth" valueMinor={113804616} dotColor="var(--color-iris)" />
        <KpiCard label="Sample Inflow" valueMinor={7466100} prevMinor={6900000} dir="upGood" dotColor="var(--color-mint)" />
        <KpiCard label="Sample Spend" valueMinor={2845000} prevMinor={3214000} dir="upBad" dotColor="var(--color-ember)" />
      </div>
      <Card title="Buttons & Badges">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Badge tone="mint">Verified</Badge>
          <Badge tone="ember">Review</Badge>
          <Badge tone="violet">Gemini 4</Badge>
        </div>
      </Card>
      <Card title="Designed Form Controls (Zero Native Inputs)">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput placeholder="Search merchants..." />
          <Select
            value={sel}
            onValueChange={setSel}
            options={[
              { value: "savings", label: "Savings Bank" },
              { value: "fd", label: "Fixed Deposit" },
              { value: "gold", label: "24K Gold" },
            ]}
          />
          <SegmentedControl
            label="Demo range"
            value={seg}
            onChange={setSeg}
            options={[
              ["7d", "7d"],
              ["1M", "1M"],
              ["1Y", "1Y"],
            ]}
          />
          <div className="flex items-center gap-4">
            <Switch ariaLabel="Demo switch" checked={sw} onCheckedChange={setSw} />
            <Checkbox checked={chk} onCheckedChange={setChk} label="Save merchant rule" />
          </div>
        </div>
      </Card>
    </div>
  );
}
