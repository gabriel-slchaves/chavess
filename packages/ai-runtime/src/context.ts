import type { ChavessDb } from "@chavess/db";
import type { AiProjectContext } from "./types.js";

export function buildProjectContext(db: ChavessDb, projectId: string): AiProjectContext {
  const project = db.getProject(projectId);
  const missions = db.listMissions(projectId);
  const tasks = db.listTasks(projectId);
  const learnings = db.listLearnings(projectId);

  return {
    project,
    missionSummary:
      missions.map((mission) => `${mission.identifier} [${mission.status}] ${mission.title}: ${mission.objective}`).join("\n") ||
      "(sem missoes registradas)",
    taskSummary:
      tasks.map((task) => `${task.identifier} [${task.status}] ${task.assigneeRole}: ${task.title}`).join("\n") ||
      "(sem tasks registradas)",
    memorySummary:
      learnings
        .slice(0, 8)
        .map((learning) => `${learning.scope}: ${learning.title}\n${learning.body.slice(0, 1200)}`)
        .join("\n\n") || "(sem memoria registrada)",
  };
}
