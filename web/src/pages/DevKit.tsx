import { useState } from "react";
import KpiCard from "../components/KpiCard";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  PageHeader,
  SegmentedControl,
  Select,
  Switch,
  TerminalCard,
  TextInput,
} from "../components/kit";

export default function DevKitPage() {
  const [seg, setSeg] = useState<"7d" | "1M" | "1Y">("1M");
  const [sel, setSel] = useState("savings");
  const [sw, setSw] = useState(true);
  const [chk, setChk] = useState(true);

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <PageHeader
        eyebrow="Modal x Sandclock Design System"
        title="Mintrail Terminal Kit"
        subtitle="Radix UI primitives styled exclusively with tokens.css"
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Net Worth (Signal)" valueMinor={113804616} highlight />
        <KpiCard
          label="Monthly Inflow"
          valueMinor={7466100}
          prevMinor={6900000}
          dir="upGood"
          dotColor="var(--color-signal)"
        />
        <KpiCard
          label="True Spend"
          valueMinor={2845000}
          prevMinor={3214000}
          dir="upBad"
          dotColor="var(--color-ember)"
        />
      </div>

      <Card eyebrow="Actions & Signals" title="Buttons & Badges">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="accent">Accent Pill</Button>
          <Button variant="primary">Signal Primary</Button>
          <Button variant="engraved">Engraved Iron</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="chalk">Chalk Pill</Button>
          <Button variant="danger">Danger</Button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge tone="live">LIVE</Badge>
          <Badge tone="mint">Verified</Badge>
          <Badge tone="ember">Review</Badge>
          <Badge tone="violet">AI Engine</Badge>
          <Badge tone="info">Neutral</Badge>
        </div>
      </Card>

      <TerminalCard title="terminal://preview" status={<Badge tone="mint">OK</Badge>}>
        <pre className="mono text-xs leading-relaxed text-t2">
          <span className="text-lime">pipeline</span>
          <span className="text-t1">.verify_checksum</span>(opening=6227571, closing=4826010)
          {"\n"}
          <span className="text-t3">// delta = 0 paise, 604 rows reconciled</span>
        </pre>
      </TerminalCard>

      <Card eyebrow="Radix Primitives" title="Designed Form Controls (Zero Native Inputs)">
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
