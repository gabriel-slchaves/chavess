import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import type {
  AiActionRequest,
  AiChatSession,
  AiEvent,
  AiMessage,
  AiModel,
  AiMode,
  AiSettings,
  AuthUser,
  GateResult,
  Mission,
  Project,
  ProjectDashboard,
  Run,
  Task,
  UserApiKey,
} from "@chavess/shared";
import "./styles.css";

const API_BASE = import.meta.env.VITE_CHAVESS_API_BASE ?? "http://127.0.0.1:4242";

type Lang = "pt-BR" | "en";
type Theme = "light" | "dark";

function App() {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<ProjectDashboard | null>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [models, setModels] = useState<AiModel[]>([]);
  const [sessions, setSessions] = useState<AiChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [approvals, setApprovals] = useState<AiActionRequest[]>([]);
  const [events, setEvents] = useState<AiEvent[]>([]);
  const [apiKeys, setApiKeys] = useState<UserApiKey[]>([]);
  const [lang, setLang] = useStoredState<Lang>("chavess.lang", "pt-BR");
  const [theme, setTheme] = useStoredState<Theme>("chavess.theme", "light");
  const [error, setError] = useState<string | null>(null);
  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? projects[0],
    [projects, selectedProjectId],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    void fetchJson<{ user: AuthUser | null }>("/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    void refreshProjects();
  }, []);

  useEffect(() => {
    if (!selectedProject || !user) {
      setDashboard(null);
      setMissions([]);
      setTasks([]);
      setSettings(null);
      setModels([]);
      setSessions([]);
      setActiveSessionId(null);
      setMessages([]);
      setApprovals([]);
      setEvents([]);
      return;
    }
    void refreshProjectData(selectedProject.id);
  }, [selectedProject, user]);

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    void fetchJson<{ messages: AiMessage[] }>(
      `/api/projects/${selectedProject?.id}/chat/sessions/${activeSessionId}/messages`,
    )
      .then((data) => setMessages(data.messages))
      .catch((reason: unknown) => setError(formatError(reason)));
  }, [activeSessionId, selectedProject?.id]);

  async function refreshProjects() {
    try {
      const data = await fetchJson<{ projects: Project[] }>("/api/projects");
      setProjects(data.projects);
      setSelectedProjectId((current) => current ?? data.projects[0]?.id ?? null);
      setError(null);
    } catch (reason) {
      setError(formatError(reason));
    }
  }

  async function refreshProjectData(projectId: string) {
    try {
      const [nextDashboard, nextMissions, nextTasks, nextSettings, nextModels, nextSessions, nextApprovals, nextEvents] =
        await Promise.all([
          fetchJson<ProjectDashboard>(`/api/projects/${projectId}/dashboard`),
          fetchJson<{ missions: Mission[] }>(`/api/projects/${projectId}/missions`),
          fetchJson<{ tasks: Task[] }>(`/api/projects/${projectId}/tasks`),
          fetchJson<{ settings: AiSettings }>(`/api/projects/${projectId}/ai/settings`),
          fetchJson<{ models: AiModel[] }>(`/api/projects/${projectId}/ai/models`),
          fetchJson<{ sessions: AiChatSession[] }>(`/api/projects/${projectId}/chat/sessions`),
          fetchJson<{ approvals: AiActionRequest[] }>(`/api/projects/${projectId}/approvals?status=pending`),
          fetchJson<{ events: AiEvent[] }>(`/api/projects/${projectId}/events`),
        ]);
      setDashboard(nextDashboard);
      setMissions(nextMissions.missions);
      setTasks(nextTasks.tasks);
      setSettings(nextSettings.settings);
      setModels(nextModels.models);
      setSessions(nextSessions.sessions);
      setActiveSessionId((current) => current ?? nextSessions.sessions[0]?.id ?? null);
      setApprovals(nextApprovals.approvals);
      setEvents(nextEvents.events);
      setError(null);
    } catch (reason) {
      setError(formatError(reason));
    }
  }

  async function refreshApiKeys() {
    if (!user) {
      return;
    }
    const data = await fetchJson<{ keys: UserApiKey[] }>("/api/user/api-keys");
    setApiKeys(data.keys);
  }

  useEffect(() => {
    void refreshApiKeys().catch(() => setApiKeys([]));
  }, [user]);

  return (
    <AuthGate user={user} onAuth={setUser}>
      <main className="shell">
        <aside className="sidebar">
          <div className="brand">
            <span className="mark">C</span>
            <div>
              <strong>Chavess</strong>
              <small>AI-native control plane</small>
            </div>
          </div>
          <Toolbar
            lang={lang}
            theme={theme}
            onLang={() => setLang(lang === "pt-BR" ? "en" : "pt-BR")}
            onTheme={() => setTheme(theme === "light" ? "dark" : "light")}
            onLogout={async () => {
              await fetchJson("/api/auth/logout", { method: "POST" });
              setUser(null);
            }}
          />
          <section className="project-list" aria-label="Projects">
            {projects.length === 0 ? (
              <p className="muted">Nenhum projeto registrado.</p>
            ) : (
              projects.map((project) => (
                <button
                  className={project.id === selectedProject?.id ? "project active" : "project"}
                  key={project.id}
                  onClick={() => setSelectedProjectId(project.id)}
                  type="button"
                >
                  <span>{project.name}</span>
                  <small>{project.cwd}</small>
                </button>
              ))
            )}
          </section>
        </aside>

        <section className="content">
          <header className="topbar">
            <div>
              <p className="eyebrow">Local daemon</p>
              <h1>{dashboard?.project.name ?? "Chavess Control Center"}</h1>
            </div>
            <span className={error ? "status offline" : "status online"}>{error ? "offline" : "online"}</span>
          </header>

          {error ? <div className="notice">{error}</div> : null}
          <Onboarding
            apiKeys={apiKeys}
            projects={projects}
            settings={settings}
            user={user}
            onKeySaved={refreshApiKeys}
          />
          {dashboard && selectedProject && settings ? (
            <ControlCenter
              approvals={approvals}
              dashboard={dashboard}
              events={events}
              messages={messages}
              missions={missions}
              models={models}
              onRefresh={() => refreshProjectData(selectedProject.id)}
              onSessionChange={setActiveSessionId}
              project={selectedProject}
              selectedSessionId={activeSessionId}
              sessions={sessions}
              settings={settings}
              tasks={tasks}
              onSettings={setSettings}
            />
          ) : (
            <EmptyState />
          )}
        </section>
      </main>
    </AuthGate>
  );
}

function AuthGate({
  children,
  onAuth,
  user,
}: {
  children: React.ReactNode;
  onAuth: (user: AuthUser | null) => void;
  user: AuthUser | null | undefined;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (user === undefined) {
    return <main className="auth-shell">Carregando...</main>;
  }
  if (user) {
    return <>{children}</>;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    try {
      const data = await fetchJson<{ user: AuthUser }>(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onAuth(data.user);
    } catch (reason) {
      setError(formatError(reason));
    }
  }
  return (
    <main className="auth-shell">
      <form className="auth-panel" onSubmit={submit}>
        <span className="mark">C</span>
        <h1>Chavess</h1>
        <p className="muted">Control plane local-first para Harness Engineering.</p>
        <label>
          Email
          <input autoComplete="email" onChange={(event) => setEmail(event.target.value)} type="email" value={email} />
        </label>
        <label>
          Senha
          <input
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            value={password}
          />
        </label>
        {error ? <div className="notice compact">{error}</div> : null}
        <button className="primary" type="submit">
          {mode === "login" ? "Entrar" : "Cadastrar"}
        </button>
        <button className="ghost" onClick={() => setMode(mode === "login" ? "register" : "login")} type="button">
          {mode === "login" ? "Criar conta local" : "Usar login"}
        </button>
      </form>
    </main>
  );
}

function Toolbar({
  lang,
  onLang,
  onLogout,
  onTheme,
  theme,
}: {
  lang: Lang;
  onLang: () => void;
  onLogout: () => void;
  onTheme: () => void;
  theme: Theme;
}) {
  return (
    <div className="toolbar">
      <button onClick={onLang} type="button">
        {lang}
      </button>
      <button onClick={onTheme} type="button">
        {theme === "light" ? "Dark" : "Light"}
      </button>
      <button onClick={onLogout} type="button">
        Sair
      </button>
    </div>
  );
}

function Onboarding({
  apiKeys,
  onKeySaved,
  projects,
  settings,
  user,
}: {
  apiKeys: UserApiKey[];
  onKeySaved: () => Promise<void>;
  projects: Project[];
  settings: AiSettings | null;
  user: AuthUser | null | undefined;
}) {
  const [provider, setProvider] = useState("openai");
  const [apiKey, setApiKey] = useState("");
  const needsKey = user && apiKeys.length === 0;
  const visible = user && (needsKey || projects.length === 0 || settings?.mode === "manual");
  if (!visible) {
    return null;
  }
  async function saveKey(event: React.FormEvent) {
    event.preventDefault();
    await fetchJson("/api/user/api-keys", {
      method: "POST",
      body: JSON.stringify({ provider, key: apiKey }),
    });
    setApiKey("");
    await onKeySaved();
  }
  return (
    <section className="onboarding">
      <div>
        <p className="eyebrow">Onboarding</p>
        <h2>Primeira execucao guiada</h2>
      </div>
      <ol className="steps">
        <li className="done">Conta local criada</li>
        <li className={apiKeys.length > 0 ? "done" : ""}>API key conectada</li>
        <li className={settings?.mode !== "manual" ? "done" : ""}>Modo IA selecionado</li>
        <li className={projects.length > 0 ? "done" : ""}>Projeto registrado</li>
      </ol>
      {needsKey ? (
        <form className="key-form" onSubmit={saveKey}>
          <select onChange={(event) => setProvider(event.target.value)} value={provider}>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="openrouter">OpenRouter</option>
            <option value="custom">Custom</option>
          </select>
          <input
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="API key"
            type="password"
            value={apiKey}
          />
          <button className="primary" type="submit">
            Conectar
          </button>
        </form>
      ) : null}
    </section>
  );
}

function ControlCenter(props: {
  approvals: AiActionRequest[];
  dashboard: ProjectDashboard;
  events: AiEvent[];
  messages: AiMessage[];
  missions: Mission[];
  models: AiModel[];
  onRefresh: () => Promise<void>;
  onSessionChange: (id: string | null) => void;
  onSettings: (settings: AiSettings) => void;
  project: Project;
  selectedSessionId: string | null;
  sessions: AiChatSession[];
  settings: AiSettings;
  tasks: Task[];
}) {
  return (
    <div className="control-grid">
      <section className="metrics" aria-label="Project metrics">
        <Metric label="Missions" value={props.dashboard.counts.missions} />
        <Metric label="Tasks" value={props.dashboard.counts.tasks} />
        <Metric label="Doing" value={props.dashboard.counts.inProgress} />
        <Metric label="Blocked" value={props.dashboard.counts.blocked} tone="warning" />
        <Metric label="Done" value={props.dashboard.counts.done} />
        <Metric label="Failed gates" value={props.dashboard.counts.failedGates} tone="danger" />
      </section>
      <Workbench missions={props.missions} runs={props.dashboard.recentRuns} tasks={props.tasks} gates={props.dashboard.recentGates} />
      <AIControlPanel
        models={props.models}
        onRefresh={props.onRefresh}
        onSettings={props.onSettings}
        project={props.project}
        settings={props.settings}
      />
      <ChatPanel
        disabled={props.settings.mode === "manual"}
        messages={props.messages}
        onRefresh={props.onRefresh}
        onSessionChange={props.onSessionChange}
        project={props.project}
        selectedSessionId={props.selectedSessionId}
        sessions={props.sessions}
      />
      <ApprovalsPanel approvals={props.approvals} onRefresh={props.onRefresh} project={props.project} />
      <TimelinePanel events={props.events} />
    </div>
  );
}

function Workbench({
  gates,
  missions,
  runs,
  tasks,
}: {
  gates: GateResult[];
  missions: Mission[];
  runs: Run[];
  tasks: Task[];
}) {
  const currentMission = missions.find((mission) => mission.status !== "done") ?? missions[0];
  return (
    <section className="panel wide">
      <div className="panel-head">
        <h2>Workbench</h2>
        <span className="pill">{currentMission?.identifier ?? "sem missao"}</span>
      </div>
      <p className="mission-line">{currentMission?.title ?? "Crie uma missao para iniciar o fluxo."}</p>
      <div className="board">
        <Lane title="Todo" tasks={tasks.filter((task) => task.status === "todo")} />
        <Lane title="Doing" tasks={tasks.filter((task) => task.status === "in_progress" || task.status === "in_review")} />
        <Lane title="Done" tasks={tasks.filter((task) => task.status === "done")} />
      </div>
      <div className="columns compact">
        <RunList runs={runs.slice(0, 4)} />
        <GateList gates={gates.slice(0, 4)} />
      </div>
    </section>
  );
}

function AIControlPanel({
  models,
  onRefresh,
  onSettings,
  project,
  settings,
}: {
  models: AiModel[];
  onRefresh: () => Promise<void>;
  onSettings: (settings: AiSettings) => void;
  project: Project;
  settings: AiSettings;
}) {
  const [mode, setMode] = useState<AiMode>(settings.mode);
  const [requireApproval, setRequireApproval] = useState(settings.requireApproval);
  const [allowExecution, setAllowExecution] = useState(settings.allowExecution);
  useEffect(() => {
    setMode(settings.mode);
    setRequireApproval(settings.requireApproval);
    setAllowExecution(settings.allowExecution);
  }, [settings]);
  async function save() {
    const data = await fetchJson<{ settings: AiSettings }>(`/api/projects/${project.id}/ai/settings`, {
      method: "PATCH",
      body: JSON.stringify({ mode, requireApproval, allowExecution }),
    });
    onSettings(data.settings);
    await onRefresh();
  }
  async function stop() {
    await fetchJson(`/api/projects/${project.id}/ai/stop`, { method: "POST" });
    await onRefresh();
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>AI Control</h2>
        <span className={`pill ${settings.mode}`}>{settings.mode}</span>
      </div>
      <label>
        Modo
        <select onChange={(event) => setMode(event.target.value as AiMode)} value={mode}>
          <option value="manual">Manual</option>
          <option value="assisted">Assisted</option>
          <option value="autonomous">Autonomous</option>
        </select>
      </label>
      <label className="check">
        <input checked={requireApproval} onChange={(event) => setRequireApproval(event.target.checked)} type="checkbox" />
        Aprovar antes de executar
      </label>
      <label className="check">
        <input checked={allowExecution} onChange={(event) => setAllowExecution(event.target.checked)} type="checkbox" />
        Permitir execucao
      </label>
      <div className="actions">
        <button className="primary" onClick={save} type="button">
          Salvar
        </button>
        <button className="danger" onClick={stop} type="button">
          Desligar IA
        </button>
      </div>
      <ul className="model-list">
        {models.map((model) => (
          <li key={model.id}>
            <span>{model.role}</span>
            <strong>{model.model}</strong>
            <small>{model.enabled ? "on" : "off"}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ChatPanel({
  disabled,
  messages,
  onRefresh,
  onSessionChange,
  project,
  selectedSessionId,
  sessions,
}: {
  disabled: boolean;
  messages: AiMessage[];
  onRefresh: () => Promise<void>;
  onSessionChange: (id: string | null) => void;
  project: Project;
  selectedSessionId: string | null;
  sessions: AiChatSession[];
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  async function ensureSession() {
    if (selectedSessionId) {
      return selectedSessionId;
    }
    const data = await fetchJson<{ session: AiChatSession }>(`/api/projects/${project.id}/chat/sessions`, {
      method: "POST",
      body: JSON.stringify({ title: "Workbench Chat" }),
    });
    onSessionChange(data.session.id);
    return data.session.id;
  }
  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.trim() || disabled) {
      return;
    }
    setSending(true);
    const sessionId = await ensureSession();
    await fetchJson(`/api/projects/${project.id}/chat/sessions/${sessionId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content: draft }),
    });
    setDraft("");
    setSending(false);
    await onRefresh();
  }
  return (
    <section className="panel tall">
      <div className="panel-head">
        <h2>Chat</h2>
        <select onChange={(event) => onSessionChange(event.target.value)} value={selectedSessionId ?? ""}>
          <option value="">Nova sessao</option>
          {sessions.map((session) => (
            <option key={session.id} value={session.id}>
              {session.title}
            </option>
          ))}
        </select>
      </div>
      <div className="messages">
        {disabled ? <p className="muted">Chat desativado em modo manual.</p> : null}
        {messages.map((message) => (
          <article className={`message ${message.role}`} key={message.id}>
            <small>{message.role}</small>
            <p>{message.content}</p>
          </article>
        ))}
      </div>
      <form className="chat-form" onSubmit={send}>
        <input
          disabled={disabled || sending}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="crie uma task para melhorar o runner"
          value={draft}
        />
        <button className="primary" disabled={disabled || sending} type="submit">
          Enviar
        </button>
      </form>
    </section>
  );
}

function ApprovalsPanel({
  approvals,
  onRefresh,
  project,
}: {
  approvals: AiActionRequest[];
  onRefresh: () => Promise<void>;
  project: Project;
}) {
  async function decide(action: AiActionRequest, decision: "approve" | "reject") {
    await fetchJson(`/api/projects/${project.id}/approvals/${action.id}/${decision}`, { method: "POST" });
    await onRefresh();
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Aprovacoes</h2>
        <span className="pill">{approvals.length}</span>
      </div>
      <ul className="approval-list">
        {approvals.length === 0 ? <li className="muted">Sem aprovacoes pendentes.</li> : null}
        {approvals.map((approval) => (
          <li key={approval.id}>
            <strong>{approval.title}</strong>
            <small>{approval.risk}</small>
            <div className="actions">
              <button onClick={() => decide(approval, "approve")} type="button">
                Aprovar
              </button>
              <button onClick={() => decide(approval, "reject")} type="button">
                Rejeitar
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TimelinePanel({ events }: { events: AiEvent[] }) {
  return (
    <section className="panel">
      <h2>Timeline</h2>
      <ul className="timeline">
        {events.length === 0 ? <li className="muted">Sem eventos registrados.</li> : null}
        {events.map((event) => (
          <li key={event.id}>
            <span>{new Date(event.createdAt).toLocaleTimeString()}</span>
            <strong>{event.summary}</strong>
            <small>{event.type}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Metric({ label, value, tone }: { label: string; value: number; tone?: "warning" | "danger" }) {
  return (
    <div className={`metric ${tone ?? ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Lane({ tasks, title }: { tasks: Task[]; title: string }) {
  return (
    <div className="lane">
      <div className="lane-title">
        <strong>{title}</strong>
        <span>{tasks.length}</span>
      </div>
      {tasks.map((task) => (
        <article className="task-card" key={task.id}>
          <span className="id">{task.identifier}</span>
          <strong>{task.title}</strong>
          <small>{task.assigneeRole}</small>
        </article>
      ))}
    </div>
  );
}

function RunList({ runs }: { runs: Run[] }) {
  if (runs.length === 0) {
    return <p className="muted">No runs yet.</p>;
  }
  return (
    <ul className="rows">
      {runs.map((run) => (
        <li key={run.id}>
          <span className="id">{run.agentRole}</span>
          <span>{run.adapter}</span>
          <span className={`pill ${run.status}`}>{run.status}</span>
        </li>
      ))}
    </ul>
  );
}

function GateList({ gates }: { gates: GateResult[] }) {
  if (gates.length === 0) {
    return <p className="muted">No gates recorded.</p>;
  }
  return (
    <ul className="rows gates">
      {gates.map((gate) => (
        <li key={gate.id}>
          <span className="id">{gate.name}</span>
          <span>{gate.command}</span>
          <span className={`pill ${gate.status}`}>{gate.status}</span>
        </li>
      ))}
    </ul>
  );
}

function EmptyState() {
  return (
    <section className="empty">
      <h2>Registre um projeto para iniciar</h2>
      <p>Execute `pnpm chavess init --cwd &lt;project&gt;` e atualize esta tela.</p>
    </section>
  );
}

function useStoredState<T extends string>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => (localStorage.getItem(key) as T | null) ?? fallback);
  return [
    value,
    (next) => {
      localStorage.setItem(key, next);
      setValue(next);
    },
  ];
}

async function fetchJson<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

createRoot(document.getElementById("root")!).render(<App />);
