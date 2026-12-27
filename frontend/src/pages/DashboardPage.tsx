import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Bug,
  CheckCircle2,
  Gauge,
  ExternalLink,
  Plus,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { Button } from '../components/ui/Button';
import { Badge, statusVariant } from '../components/ui/Badge';
import { formatDateTime, formatDuration } from '../utils/format';

const tooltipStyle = {
  backgroundColor: '#0F172A',
  borderColor: '#2B3648',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#F1F5F9',
};

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { analytics, executions, applications, backendConnected } = useApp();
  const passedTests = analytics.executionTrend.reduce((total, day) => total + day.passed, 0);
  const failedTests = analytics.executionTrend.reduce((total, day) => total + day.failed, 0);
  const criticalBugs =
    analytics.bugsBySeverity.find((entry) => entry.severity === 'Critical')?.count ?? 0;
  const qualityScore = applications.length
    ? Math.round(applications.reduce((total, app) => total + app.passRate, 0) / applications.length)
    : analytics.summary.testPassRate;

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="dashboard-hero relative overflow-hidden rounded-2xl border border-blue-400/15 bg-gradient-to-br from-[#121B32] via-[#121629] to-[#171431] p-5 shadow-[0_20px_60px_rgba(37,99,235,0.08)] sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-28 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute right-1/4 -bottom-32 h-56 w-56 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Quality overview
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
              A live view of application health, autonomous test runs, and the defects that matter most.
            </p>
          </div>
          <div className="ai-core-scene" aria-hidden="true">
            <div className="ai-core-orbit ai-core-orbit-one" />
            <div className="ai-core-orbit ai-core-orbit-two" />
            <div className="ai-core-orbit ai-core-orbit-three" />
            <div className="ai-core-sphere">
              <Sparkles className="h-7 w-7" />
            </div>
            <span className="ai-core-particle ai-core-particle-one" />
            <span className="ai-core-particle ai-core-particle-two" />
            <span className="ai-core-particle ai-core-particle-three" />
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {backendConnected && (
              <span className="inline-flex items-center gap-2 rounded-xl border border-[#2B3648]/80 bg-[#0B0F19]/50 px-3 py-2 text-[11px] text-slate-400">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                Backend connected
              </span>
            )}
            <Button variant="secondary" size="md" onClick={() => navigate('/bugs')}>
              View Open Bugs
            </Button>
            <Button
              variant="primary"
              size="md"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => navigate('/live-testing')}
            >
              New Task
            </Button>
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label="Total tests"
          value={analytics.summary.totalTestsExecuted.toLocaleString()}
          icon={<Activity className="h-4 w-4" />}
          accent="blue"
          subtitle="All recorded runs"
        />
        <StatCard
          label="Passed tests"
          value={passedTests.toLocaleString()}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="green"
          subtitle="Past 7 days"
        />
        <StatCard
          label="Failed tests"
          value={failedTests.toLocaleString()}
          icon={<XCircle className="h-4 w-4" />}
          accent="red"
          subtitle="Past 7 days"
        />
        <StatCard
          label="Bugs discovered"
          value={analytics.summary.bugsDiscovered}
          icon={<Bug className="h-4 w-4" />}
          accent="red"
          subtitle="Across applications"
        />
        <StatCard
          label="Critical bugs"
          value={criticalBugs}
          icon={<ShieldAlert className="h-4 w-4" />}
          accent="violet"
          subtitle="Requires attention"
        />
        <StatCard
          label="Quality score"
          value={`${qualityScore}%`}
          icon={<Gauge className="h-4 w-4" />}
          accent="green"
          subtitle="Overall pass rate"
          progress={qualityScore}
        />
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="chart-panel lg:col-span-2">
          <CardHeader
            title="Test Execution Trend"
            description="Total test runs completed over the past 7 days"
          />
          <div className="h-72 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.executionTrend}>
                <defs>
                  <linearGradient id="execTotalGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="execPassGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Runs"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="url(#execTotalGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="passed"
                  name="Passed"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#execPassGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="chart-panel">
          <CardHeader
            title="Bugs by Severity"
            description="Distribution across active detections"
          />
          <div className="h-72 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.bugsBySeverity} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" horizontal={false} />
                <XAxis type="number" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  dataKey="severity"
                  type="category"
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={62}
                />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="count" name="Bugs" radius={[0, 6, 6, 0]} barSize={22}>
                  {analytics.bugsBySeverity.map((entry) => (
                    <Cell key={entry.severity} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="chart-panel lg:col-span-2">
          <CardHeader
            title="Passed vs Failed Tests"
            description="Daily assertion outcomes across all registered targets"
          />
          <div className="h-64 px-3 pt-4 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.executionTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" vertical={false} />
                <XAxis dataKey="date" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="passed" name="Passed" fill="#10B981" radius={[4, 4, 0, 0]} barSize={18} />
                <Bar dataKey="failed" name="Failed" fill="#EF4444" radius={[4, 4, 0, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="chart-panel">
          <CardHeader
            title="Defect Breakdown"
            description="Functional vs Visual vs Usability vs A11y"
          />
          <div className="flex h-64 flex-col items-center justify-center px-4 pb-4">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.bugsByCategory}
                    dataKey="count"
                    nameKey="category"
                    innerRadius={48}
                    outerRadius={72}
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
            <div className="grid w-full grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              {analytics.bugsByCategory.map((item) => (
                <div key={item.category} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.category}
                  </span>
                  <span className="font-mono font-medium text-slate-200">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Executions Table */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Recent Executions"
          description="Latest autonomous test runs captured by Playwright workers"
          action={
            <Button variant="ghost" size="sm" onClick={() => navigate('/execution')}>
              View All
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1F2937] bg-[#0D1320] text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Test ID</th>
                <th className="px-5 py-3">Application</th>
                <th className="px-5 py-3">Test Scenario</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Duration</th>
                <th className="px-5 py-3">Execution Date</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937]">
              {executions.slice(0, 6).map((exec) => (
                <tr
                  key={exec.id}
                  className="transition-colors hover:bg-slate-800/35"
                >
                  <td className="px-5 py-3.5 font-mono font-medium text-blue-400">{exec.id}</td>
                  <td className="px-5 py-3.5 font-medium text-slate-200">{exec.applicationName}</td>
                  <td className="max-w-xs truncate px-5 py-3.5 text-slate-400">
                    {exec.scenarioTitle}
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant={statusVariant(exec.status)} dot>
                      {exec.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-slate-300">
                    {formatDuration(exec.durationSec)}
                  </td>
                  <td className="px-5 py-3.5 text-slate-400">{formatDateTime(exec.executedAt)}</td>
                  <td className="px-5 py-3.5 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate('/execution')}
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
