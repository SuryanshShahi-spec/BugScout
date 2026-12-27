import React from 'react';
import { CheckCircle2, Compass, Crosshair, Target } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/dashboard/StatCard';
import { Card, CardHeader } from '../components/ui/Card';

const tooltipStyle = {
  backgroundColor: '#0F172A',
  borderColor: '#2B3648',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#F1F5F9',
};

export const AnalyticsPage: React.FC = () => {
  const { analytics, executions, retestHistory } = useApp();
  const executionDurationTrend = executions
    .slice(0, 8)
    .reverse()
    .map((execution) => ({
      run: execution.id,
      scenario: execution.scenarioTitle,
      duration: execution.durationSec,
    }));
  const retestingOutcomes = Object.values(
    retestHistory.reduce<
      Record<string, { date: string; fixed: number; unresolved: number; regressions: number }>
    >((daily, item) => {
      const date = item.executedAt.slice(0, 10);
      const outcome = daily[date] ?? { date, fixed: 0, unresolved: 0, regressions: 0 };
      if (item.result === 'Fixed') outcome.fixed += 1;
      if (item.result === 'Unresolved') outcome.unresolved += 1;
      if (item.result === 'Regression Detected') outcome.regressions += 1;
      daily[date] = outcome;
      return daily;
    }, {})
  )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Analytics</h2>
          <p className="mt-1 text-sm text-slate-400">
            Review detection accuracy, journey coverage, and quality trends across your apps.
          </p>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Bug Detection Precision"
          value={`${analytics.summary.precision}%`}
          icon={<Crosshair className="h-4 w-4" />}
          accent="blue"
          subtitle="low false positives"
        />
        <StatCard
          label="Bug Detection Recall"
          value={`${analytics.summary.recall}%`}
          icon={<Target className="h-4 w-4" />}
          accent="violet"
          subtitle="real defects caught"
        />
        <StatCard
          label="User Journey Coverage"
          value={`${analytics.summary.userJourneyCoverage}%`}
          icon={<Compass className="h-4 w-4" />}
          accent="green"
        />
        <StatCard
          label="Execution Success Rate"
          value={`${analytics.summary.testPassRate}%`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="green"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="chart-panel">
          <CardHeader
            title="Bugs Discovered Over Time"
            description="Daily defect counts broken down by severity tier"
          />
          <div className="h-72 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.bugsOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area type="monotone" dataKey="critical" stackId="1" stroke="#EF4444" fill="#EF4444" fillOpacity={0.35} />
                <Area type="monotone" dataKey="high" stackId="1" stroke="#F97316" fill="#F97316" fillOpacity={0.3} />
                <Area type="monotone" dataKey="medium" stackId="1" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.25} />
                <Area type="monotone" dataKey="low" stackId="1" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="chart-panel">
          <CardHeader
            title="Application Testing Coverage"
            description="Journey coverage vs execution pass rate by application"
          />
          <div className="h-72 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.applicationCoverage}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="coverage" name="Coverage %" fill="#8B5CF6" radius={[4, 4, 0, 0]} barSize={20} />
                <Bar dataKey="passRate" name="Pass Rate %" fill="#3B82F6" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="chart-panel">
          <CardHeader
            title="Bugs by Severity"
            description="Total open and verified defects by priority impact"
          />
          <div className="h-64 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.bugsBySeverity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                <XAxis dataKey="severity" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="count" name="Count" radius={[6, 6, 0, 0]} barSize={36}>
                  {analytics.bugsBySeverity.map((entry) => (
                    <Cell key={entry.severity} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="chart-panel">
          <CardHeader
            title="Issue Category Distribution"
            description="Functional vs Visual vs Usability vs Accessibility issues"
          />
          <div className="flex h-64 flex-col items-center justify-center px-4 pb-4">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.bugsByCategory}
                    dataKey="count"
                    nameKey="category"
                    innerRadius={50}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {analytics.bugsByCategory.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} stroke="#111827" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-4 text-xs">
              {analytics.bugsByCategory.map((item) => (
                <div key={item.category} className="flex items-center gap-1.5 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span>{item.category}</span>
                  <span className="font-mono text-slate-500">({item.count})</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="chart-panel">
          <CardHeader
            title="Execution time"
            description="Measured duration for recent completed test runs"
          />
          <div className="h-72 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={executionDurationTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                <XAxis dataKey="run" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  unit="s"
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [`${value}s`, 'Duration']}
                  labelFormatter={(label, payload) =>
                    payload?.[0]?.payload?.scenario
                      ? `${label} · ${payload[0].payload.scenario}`
                      : label
                  }
                />
                <Line
                  type="monotone"
                  dataKey="duration"
                  name="Duration"
                  stroke="#8B5CF6"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#A78BFA', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#C4B5FD', stroke: '#6D28D9', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="chart-panel">
          <CardHeader
            title="Retest outcomes"
            description="Daily fixed, unresolved, and regression results"
          />
          <div className="h-72 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={retestingOutcomes}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                <XAxis dataKey="date" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="fixed" name="Fixed" stackId="outcomes" fill="#10B981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="unresolved" name="Unresolved" stackId="outcomes" fill="#F59E0B" />
                <Bar dataKey="regressions" name="Regression" stackId="outcomes" fill="#EF4444" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
};
