"use client";

import type { ApexOptions } from "apexcharts";
import dynamic from "next/dynamic";
import { startTransition, useDeferredValue, useEffect, useId, useState } from "react";

const ApexChart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

type Priority = "Low" | "Medium" | "High";
type SortOption = "Newest" | "Oldest" | "Priority" | "Due soon";
type TaskStatus = "Hold" | "In Progress" | "Done";
type StatusFilter = "All" | "Open" | TaskStatus;
type HomeCanvas = "List" | "Board";
type PermissionKey =
  | "MANAGE_COMPANY_SETTINGS"
  | "MANAGE_USERS"
  | "MANAGE_ROLES"
  | "MANAGE_PROJECTS"
  | "MANAGE_TASKS"
  | "VIEW_REPORTS"
  | "MANAGE_NOTIFICATIONS";

type WorkspaceUser = {
  id: string;
  name: string;
  initials: string;
  tone: string;
  roleId: string;
  role: "SUPERADMINISTRATOR" | "ADMINISTRATOR" | "MEMBER";
  roleName: string;
  permissions: PermissionKey[];
  telegramNumber: string;
  telegramChatId: string;
  telegramConnected: boolean;
  hasPassword: boolean;
};

type WorkspaceRole = {
  id: string;
  name: string;
  slug: string;
  description: string;
  baseRole: "SUPERADMINISTRATOR" | "ADMINISTRATOR" | "MEMBER";
  permissions: PermissionKey[];
  userCount: number;
  isSystem: boolean;
};

type WorkspaceProject = {
  id: string;
  name: string;
  slug: string;
  taskCount: number;
  openTaskCount: number;
};

type Subtask = {
  id: string;
  title: string;
  completed: boolean;
  assigneeId: string;
};

type Task = {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  priority: Priority;
  category: string;
  projectId: string;
  projectName: string;
  assigneeId: string;
  status: TaskStatus;
  subtasks: Subtask[];
  createdAt: string;
  updatedAt: string;
};

type TaskDraft = {
  title: string;
  description: string;
  dueDate: string;
  priority: Priority;
  projectId: string;
  assigneeId: string;
  status: TaskStatus;
  subtaskInput: string;
  subtasks: Subtask[];
};

type ProjectDraft = {
  name: string;
};

type UserDraft = {
  name: string;
  telegramNumber: string;
  telegramChatId: string;
  password: string;
  color: string;
  roleId: string;
};

type RoleDraft = {
  name: string;
  description: string;
  baseRole: "SUPERADMINISTRATOR" | "ADMINISTRATOR" | "MEMBER";
  permissions: PermissionKey[];
};

type AuthForm = {
  companyName: string;
  name: string;
  telegramNumber: string;
  password: string;
  telegramChatId: string;
};

type SessionUser = {
  id: string;
  companyId: string;
  companyName: string;
  roleId: string;
  roleName: string;
  name: string;
  initials: string;
  color: string;
  role: "SUPERADMINISTRATOR" | "ADMINISTRATOR" | "MEMBER";
  permissions: PermissionKey[];
  telegramNumber: string;
  telegramChatId: string;
  telegramConnectCode: string;
};

type WorkspaceResponse = {
  company: {
    id: string;
    name: string;
  };
  permissions: PermissionKey[];
  roles: WorkspaceRole[];
  users: WorkspaceUser[];
  projects: WorkspaceProject[];
  tasks: Task[];
  currentUser: SessionUser;
};

type WorkspaceView =
  | "Dashboard"
  | "Home"
  | "Inbox"
  | "My Tasks"
  | "Replies"
  | "Assigned"
  | "Users"
  | "Roles";
type ProductView = "Docs" | "Forms" | "Whiteboards" | "Goals" | "Timesheet";
type ActiveView = WorkspaceView | ProductView;
type DesktopNotificationPermission = NotificationPermission | "unsupported";

const DESKTOP_DEADLINE_NOTIFICATION_INTERVAL_MS = 10 * 60 * 1000;
const TELEGRAM_REFRESH_NOTIFICATION_INTERVAL_MS = 10 * 60 * 1000;
const PERMISSION_LABELS: Record<PermissionKey, string> = {
  MANAGE_COMPANY_SETTINGS: "Company settings",
  MANAGE_USERS: "Users",
  MANAGE_ROLES: "Roles",
  MANAGE_PROJECTS: "Projects",
  MANAGE_TASKS: "Tasks",
  VIEW_REPORTS: "Reports",
  MANAGE_NOTIFICATIONS: "Notifications",
};

const WORKSPACE_ITEMS = [
  { label: "Dashboard", icon: "◫" },
  { label: "Home", icon: "⌂" },
  { label: "Inbox", icon: "◔" },
  { label: "My Tasks", icon: "✓" },
  { label: "Replies", icon: "↩" },
  { label: "Assigned", icon: "@" },
  { label: "Users", icon: "👥" },
  { label: "Roles", icon: "⚿" },
] as const satisfies ReadonlyArray<{ label: WorkspaceView; icon: string }>;

const PRODUCT_ITEMS = [
  { label: "Docs", icon: "◧" },
  { label: "Forms", icon: "☑" },
  { label: "Whiteboards", icon: "✎" },
  { label: "Goals", icon: "◉" },
  { label: "Timesheet", icon: "◷" },
] as const satisfies ReadonlyArray<{ label: ProductView; icon: string }>;

const RAIL_ITEMS = ["⌘", "⌂", "☰", "◨", "✦", "⚙"];

const MODAL_TABS = ["Task", "Doc", "Reminder", "Whiteboard", "Dashboard"] as const;
const TASK_STATUS_OPTIONS = ["Hold", "In Progress", "Done"] as const satisfies ReadonlyArray<TaskStatus>;
const STATUS_FILTER_OPTIONS = [
  "All",
  "Open",
  "Hold",
  "In Progress",
  "Done",
] as const satisfies ReadonlyArray<StatusFilter>;

const priorityWeight: Record<Priority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

const defaultDraft: TaskDraft = {
  title: "",
  description: "",
  dueDate: "",
  priority: "Medium",
  projectId: "",
  assigneeId: "",
  status: "In Progress",
  subtaskInput: "",
  subtasks: [],
};

const defaultProjectDraft: ProjectDraft = {
  name: "",
};

const defaultUserDraft: UserDraft = {
  name: "",
  telegramNumber: "",
  telegramChatId: "",
  password: "",
  color: "",
  roleId: "",
};

const defaultRoleDraft: RoleDraft = {
  name: "",
  description: "",
  baseRole: "MEMBER",
  permissions: ["MANAGE_TASKS", "MANAGE_NOTIFICATIONS"],
};

const defaultAuthForm: AuthForm = {
  companyName: "",
  name: "",
  telegramNumber: "",
  password: "",
  telegramChatId: "",
};

function normalizeUsers(value: unknown): WorkspaceUser[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const user = item as Partial<WorkspaceUser>;

      if (typeof user.id !== "string" || typeof user.name !== "string") {
        return null;
      }

      return {
        id: user.id,
        name: user.name,
        initials: typeof user.initials === "string" ? user.initials : user.name.slice(0, 2),
        tone: typeof user.tone === "string" ? user.tone : "muted",
        roleId: typeof user.roleId === "string" ? user.roleId : "",
        role:
          user.role === "SUPERADMINISTRATOR" ||
          user.role === "ADMINISTRATOR" ||
          user.role === "MEMBER"
            ? user.role
            : "MEMBER",
        roleName:
          typeof user.roleName === "string" && user.roleName.trim()
            ? user.roleName
            : "Member",
        permissions: normalizePermissions(user.permissions),
        telegramNumber:
          typeof user.telegramNumber === "string" ? user.telegramNumber : "",
        telegramChatId:
          typeof user.telegramChatId === "string" ? user.telegramChatId : "",
        hasPassword: Boolean(user.hasPassword),
        telegramConnected: Boolean(user.telegramConnected),
      };
    })
    .filter((item): item is WorkspaceUser => item !== null);
}

function normalizePermissions(value: unknown): PermissionKey[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (permission): permission is PermissionKey =>
      permission === "MANAGE_COMPANY_SETTINGS" ||
      permission === "MANAGE_USERS" ||
      permission === "MANAGE_ROLES" ||
      permission === "MANAGE_PROJECTS" ||
      permission === "MANAGE_TASKS" ||
      permission === "VIEW_REPORTS" ||
      permission === "MANAGE_NOTIFICATIONS",
  );
}

function normalizeRoles(value: unknown): WorkspaceRole[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const role = item as Partial<WorkspaceRole>;

      if (typeof role.id !== "string" || typeof role.name !== "string") {
        return null;
      }

      return {
        id: role.id,
        name: role.name,
        slug: typeof role.slug === "string" ? role.slug : `role-${index}`,
        description: typeof role.description === "string" ? role.description : "",
        baseRole:
          role.baseRole === "SUPERADMINISTRATOR" ||
          role.baseRole === "ADMINISTRATOR" ||
          role.baseRole === "MEMBER"
            ? role.baseRole
            : "MEMBER",
        permissions: normalizePermissions(role.permissions),
        userCount: typeof role.userCount === "number" ? role.userCount : 0,
        isSystem: Boolean(role.isSystem),
      };
    })
    .filter((item): item is WorkspaceRole => item !== null);
}

function normalizeSubtasks(value: unknown): Subtask[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const subtask = item as Partial<Subtask>;
      const title = typeof subtask.title === "string" ? subtask.title.trim() : "";

      if (!title) {
        return null;
      }

      return {
        id:
          typeof subtask.id === "string" && subtask.id
            ? subtask.id
            : `subtask-${index}`,
        title,
        completed: Boolean(subtask.completed),
        assigneeId: typeof subtask.assigneeId === "string" ? subtask.assigneeId : "",
      };
    })
    .filter((item): item is Subtask => item !== null);
}

function normalizeTasks(value: unknown): Task[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const task = item as Partial<Task>;

      if (typeof task.title !== "string" || !task.title.trim()) {
        return null;
      }

      return {
        id: typeof task.id === "string" && task.id ? task.id : `task-${index}`,
        title: task.title.trim(),
        description: typeof task.description === "string" ? task.description : "",
        dueDate: typeof task.dueDate === "string" ? task.dueDate : "",
        priority:
          task.priority === "High" || task.priority === "Medium" || task.priority === "Low"
            ? task.priority
            : "Medium",
        category:
          typeof task.category === "string" && task.category.trim()
            ? task.category
            : "General",
        projectId: typeof task.projectId === "string" ? task.projectId : "",
        projectName:
          typeof task.projectName === "string" && task.projectName.trim()
            ? task.projectName
            : typeof task.category === "string" && task.category.trim()
              ? task.category
              : "General",
        assigneeId: typeof task.assigneeId === "string" ? task.assigneeId : "",
        status:
          task.status === "Hold" ||
          task.status === "In Progress" ||
          task.status === "Done"
            ? task.status
            : "In Progress",
        subtasks: normalizeSubtasks(task.subtasks),
        createdAt:
          typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString(),
        updatedAt:
          typeof task.updatedAt === "string" ? task.updatedAt : new Date().toISOString(),
      };
    })
    .filter((item): item is Task => item !== null);
}

function normalizeProjects(value: unknown): WorkspaceProject[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const project = item as Partial<WorkspaceProject>;

      if (typeof project.name !== "string" || !project.name.trim()) {
        return null;
      }

      return {
        id: typeof project.id === "string" && project.id ? project.id : `project-${index}`,
        name: project.name.trim(),
        slug: typeof project.slug === "string" ? project.slug : project.name.trim(),
        taskCount: typeof project.taskCount === "number" ? project.taskCount : 0,
        openTaskCount: typeof project.openTaskCount === "number" ? project.openTaskCount : 0,
      };
    })
    .filter((item): item is WorkspaceProject => item !== null);
}

function toPayload(draft: TaskDraft) {
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    dueDate: draft.dueDate,
    priority: draft.priority,
    projectId: draft.projectId,
    assigneeId: draft.assigneeId,
    status: draft.status,
    subtasks: normalizeSubtasks(draft.subtasks),
  };
}

function normalizeSessionUser(value: unknown): SessionUser | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const user = value as Partial<SessionUser>;

  if (typeof user.id !== "string" || typeof user.name !== "string") {
    return null;
  }

  return {
    id: user.id,
    companyId: typeof user.companyId === "string" ? user.companyId : "",
    companyName: typeof user.companyName === "string" ? user.companyName : "",
    roleId: typeof user.roleId === "string" ? user.roleId : "",
    roleName: typeof user.roleName === "string" ? user.roleName : "Member",
    name: user.name,
    initials: typeof user.initials === "string" ? user.initials : user.name.slice(0, 2),
    color: typeof user.color === "string" ? user.color : "teal",
    role:
      user.role === "SUPERADMINISTRATOR" ||
      user.role === "ADMINISTRATOR" ||
      user.role === "MEMBER"
        ? user.role
        : "MEMBER",
    permissions: normalizePermissions(user.permissions),
    telegramNumber: typeof user.telegramNumber === "string" ? user.telegramNumber : "",
    telegramChatId: typeof user.telegramChatId === "string" ? user.telegramChatId : "",
    telegramConnectCode:
      typeof user.telegramConnectCode === "string" ? user.telegramConnectCode : "",
  };
}

export default function TaskflowDashboard() {
  const titleId = useId();
  const [roles, setRoles] = useState<WorkspaceRole[]>([]);
  const [users, setUsers] = useState<WorkspaceUser[]>([]);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [draft, setDraft] = useState<TaskDraft>(defaultDraft);
  const [projectDraft, setProjectDraft] = useState<ProjectDraft>(defaultProjectDraft);
  const [userDraft, setUserDraft] = useState<UserDraft>(defaultUserDraft);
  const [roleDraft, setRoleDraft] = useState<RoleDraft>(defaultRoleDraft);
  const [authForm, setAuthForm] = useState<AuthForm>(defaultAuthForm);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>("Home");
  const [homeCanvas, setHomeCanvas] = useState<HomeCanvas>("List");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<TaskStatus, boolean>>({
    Hold: false,
    "In Progress": false,
    Done: false,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [sortBy, setSortBy] = useState<SortOption>("Newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const [requestError, setRequestError] = useState("");
  const [projectValidationMessage, setProjectValidationMessage] = useState("");
  const [projectRequestError, setProjectRequestError] = useState("");
  const [userValidationMessage, setUserValidationMessage] = useState("");
  const [userRequestError, setUserRequestError] = useState("");
  const [roleValidationMessage, setRoleValidationMessage] = useState("");
  const [roleRequestError, setRoleRequestError] = useState("");
  const [authError, setAuthError] = useState("");
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [subtaskAssigneeId, setSubtaskAssigneeId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isProjectSaving, setIsProjectSaving] = useState(false);
  const [isUserSaving, setIsUserSaving] = useState(false);
  const [isRoleSaving, setIsRoleSaving] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [desktopNotificationPermission, setDesktopNotificationPermission] =
    useState<DesktopNotificationPermission>("default");
  const [desktopNotificationMessage, setDesktopNotificationMessage] = useState("");

  const deferredSearchQuery = useDeferredValue(searchQuery);

  async function loadWorkspace() {
    setIsLoading(true);
    setRequestError("");

    try {
      const response = await fetch("/api/workspace", {
        cache: "no-store",
      });

      const payload = (await response.json()) as Partial<WorkspaceResponse> & {
        error?: string;
        detail?: string;
      };

      if (response.status === 401) {
        setCurrentUser(null);
        setRoles([]);
        setUsers([]);
        setProjects([]);
        setTasks([]);
        return;
      }

      if (!response.ok) {
        throw new Error(payload.detail || payload.error || "Failed to load workspace.");
      }

      const nextRoles = normalizeRoles(payload.roles);
      const nextUsers = normalizeUsers(payload.users);
      const nextProjects = normalizeProjects(payload.projects);
      const nextTasks = normalizeTasks(payload.tasks);
      const nextCurrentUser = normalizeSessionUser(payload.currentUser);
      setCurrentUser(nextCurrentUser);
      setRoles(nextRoles);
      setUsers(nextUsers);
      setProjects(nextProjects);
      setTasks(nextTasks);
      setSelectedProjectId((current) => current || nextProjects[0]?.id || "");
      setDraft((current) => ({
        ...current,
        projectId: current.projectId || nextProjects[0]?.id || "",
        assigneeId: current.assigneeId || nextCurrentUser?.id || nextUsers[0]?.id || "",
      }));
      setSubtaskAssigneeId((current) => current || nextCurrentUser?.id || nextUsers[0]?.id || "");
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Failed to load workspace.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    // Runs just after the first paint, so the effect itself never sets state.
    const timer = window.setTimeout(() => {
      setDesktopNotificationPermission(
        "Notification" in window ? window.Notification.permission : "unsupported",
      );
      void loadWorkspace();
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const activeProject =
    projects.find((project) => project.id === selectedProjectId) ?? projects[0] ?? null;
  const currentWorkspaceUser =
    users.find((user) => user.id === currentUser?.id) ??
    (currentUser
      ? {
          id: currentUser.id,
          name: currentUser.name,
          initials: currentUser.initials,
          tone: currentUser.color,
          roleId: currentUser.roleId,
          role: currentUser.role,
          roleName: currentUser.roleName,
          permissions: currentUser.permissions,
          telegramNumber: currentUser.telegramNumber,
          telegramChatId: currentUser.telegramChatId,
          telegramConnected: Boolean(currentUser.telegramChatId),
          hasPassword: true,
        }
      : null);
  const dueNowTasks = tasks.filter((task) => {
    if (task.assigneeId !== currentUser?.id || task.status === "Done" || !task.dueDate) {
      return false;
    }

    return getDaysLeft(task.dueDate) <= 0;
  });
  const selectedProjectDueSoonTasks = tasks.filter((task) => {
    if (
      task.assigneeId !== currentUser?.id ||
      task.status === "Done" ||
      !task.dueDate ||
      !selectedProjectId ||
      task.projectId !== selectedProjectId
    ) {
      return false;
    }

    return getDaysLeft(task.dueDate) <= 1;
  });
  const canManageUsers = currentUser?.permissions.includes("MANAGE_USERS") ?? false;
  const canManageRoles = currentUser?.permissions.includes("MANAGE_ROLES") ?? false;
  const canManageProjects = currentUser?.permissions.includes("MANAGE_PROJECTS") ?? false;
  const canManageTasks = currentUser?.permissions.includes("MANAGE_TASKS") ?? false;
  const defaultMemberRole =
    roles.find((role) => role.baseRole === "MEMBER" && role.isSystem) ?? roles[0] ?? null;

  const scopedTasks = selectedProjectId
    ? tasks.filter((task) => task.projectId === selectedProjectId)
    : tasks;

  const filteredTasks = scopedTasks
    .filter((task) => {
      if (statusFilter === "Open" && task.status === "Done") {
        return false;
      }

      if (
        statusFilter !== "All" &&
        statusFilter !== "Open" &&
        task.status !== statusFilter
      ) {
        return false;
      }

      const keyword = deferredSearchQuery.trim().toLowerCase();

      if (!keyword) {
        return true;
      }

      const assignee = users.find((user) => user.id === task.assigneeId)?.name ?? "";
      const subtaskText = normalizeSubtasks(task.subtasks)
        .map((subtask) => subtask.title)
        .join(" ");

      return [
        task.title,
        task.description,
        task.projectName,
        assignee,
        task.status,
        subtaskText,
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    })
    .sort((first, second) => {
      if (sortBy === "Oldest") {
        return (
          new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime()
        );
      }

      if (sortBy === "Priority") {
        return priorityWeight[first.priority] - priorityWeight[second.priority];
      }

      if (sortBy === "Due soon") {
        const firstDue = first.dueDate ? new Date(first.dueDate).getTime() : Infinity;
        const secondDue = second.dueDate ? new Date(second.dueDate).getTime() : Infinity;

        return firstDue - secondDue;
      }

      return (
        new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
      );
    });

  const openCount = scopedTasks.filter((task) => task.status !== "Done").length;
  const doneCount = scopedTasks.filter((task) => task.status === "Done").length;
  const dueSoonCount = scopedTasks.filter(
    (task) => task.status !== "Done" && getDaysLeft(task.dueDate) <= 2,
  ).length;
  const completionRate =
    scopedTasks.length === 0 ? 0 : Math.round((doneCount / scopedTasks.length) * 100);

  const groupedTasks = TASK_STATUS_OPTIONS.map((status) => ({
    status,
    tasks: filteredTasks.filter((task) => task.status === status),
  }));
  const myTasks = filteredTasks.filter((task) => task.assigneeId === currentUser?.id);
  const holdTasks = scopedTasks.filter((task) => task.status === "Hold").length;
  const assignedTasks = scopedTasks.filter((task) => task.assigneeId);
  const inboxTasks = scopedTasks.slice(0, 6);
  const replyTasks = scopedTasks.filter((task) =>
    normalizeSubtasks(task.subtasks).some((subtask) => !subtask.completed),
  );
  const docsItems = projects.map((project) => project.name);
  const goalsSummary = [
    { label: "Done", value: doneCount },
    {
      label: "In Progress",
      value: scopedTasks.filter((task) => task.status === "In Progress").length,
    },
    { label: "Hold", value: holdTasks },
  ];
  const statusChartSeries = [
    holdTasks,
    scopedTasks.filter((task) => task.status === "In Progress").length,
    doneCount,
  ];
  const projectChartSeries = projects.map((project) =>
    tasks.filter((task) => task.projectId === project.id).length,
  );
  const projectChartCategories = projects.map((project) => project.name);
  const priorityTrendSeries = [
    scopedTasks.filter((task) => task.priority === "High").length,
    scopedTasks.filter((task) => task.priority === "Medium").length,
    scopedTasks.filter((task) => task.priority === "Low").length,
  ];
  const workspaceCrumb = [
    currentUser?.companyName || "Workspace",
    activeView === "Home" ? "Workspace" : activeView,
    activeProject?.name || "Projects",
  ].join(" / ");

  function handleDraftChange<Key extends keyof TaskDraft>(
    field: Key,
    value: TaskDraft[Key],
  ) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function resetDraft() {
    setDraft({
      ...defaultDraft,
      projectId: selectedProjectId || projects[0]?.id || "",
      assigneeId: currentUser?.id || users[0]?.id || "",
    });
    setSubtaskAssigneeId(currentUser?.id || users[0]?.id || "");
    setEditingTaskId(null);
    setValidationMessage("");
    setIsModalOpen(false);
  }

  function openCreateTaskModal() {
    setEditingTaskId(null);
    setDraft((current) => ({
      ...defaultDraft,
      projectId: selectedProjectId || projects[0]?.id || current.projectId,
      assigneeId: currentUser?.id || users[0]?.id || current.assigneeId,
    }));
    setSubtaskAssigneeId(currentUser?.id || users[0]?.id || "");
    setValidationMessage("");
    setRequestError("");
    setIsModalOpen(true);
    setActiveView("Home");
    setHomeCanvas("List");
  }

  function openCreateProjectModal() {
    setProjectDraft(defaultProjectDraft);
    setEditingProjectId(null);
    setProjectValidationMessage("");
    setProjectRequestError("");
    setIsProjectModalOpen(true);
  }

  function resetProjectDraft() {
    setProjectDraft(defaultProjectDraft);
    setEditingProjectId(null);
    setProjectValidationMessage("");
    setProjectRequestError("");
    setIsProjectModalOpen(false);
  }

  function openCreateUserModal() {
    setUserDraft({
      ...defaultUserDraft,
      roleId: defaultMemberRole?.id ?? "",
    });
    setEditingUserId(null);
    setUserValidationMessage("");
    setUserRequestError("");
    setIsUserModalOpen(true);
  }

  function resetUserDraft() {
    setUserDraft({
      ...defaultUserDraft,
      roleId: defaultMemberRole?.id ?? "",
    });
    setEditingUserId(null);
    setUserValidationMessage("");
    setUserRequestError("");
    setIsUserModalOpen(false);
  }

  function openCreateRoleModal() {
    setRoleDraft(defaultRoleDraft);
    setEditingRoleId(null);
    setRoleValidationMessage("");
    setRoleRequestError("");
    setIsRoleModalOpen(true);
  }

  function resetRoleDraft() {
    setRoleDraft(defaultRoleDraft);
    setEditingRoleId(null);
    setRoleValidationMessage("");
    setRoleRequestError("");
    setIsRoleModalOpen(false);
  }

  async function handleEnableDesktopNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setDesktopNotificationPermission("unsupported");
      setDesktopNotificationMessage("Browser ini belum mendukung desktop notification.");
      return;
    }

    const permission = await window.Notification.requestPermission();
    setDesktopNotificationPermission(permission);
    setDesktopNotificationMessage(
      permission === "granted"
        ? "Desktop notification aktif. Reminder deadline akan muncul di browser ini."
        : permission === "denied"
          ? "Desktop notification diblokir. Aktifkan lagi dari pengaturan browser."
          : "Permintaan desktop notification belum disetujui.",
    );
  }

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      desktopNotificationPermission !== "granted" ||
      !currentUser
    ) {
      return;
    }

    const notifyDueTasks = () => {
      const now = Date.now();
      const sentNotifications = readDesktopNotificationState(currentUser.id);
      const nextNotifications = { ...sentNotifications };

      for (const task of tasks) {
        if (task.assigneeId !== currentUser.id || task.status === "Done" || !task.dueDate) {
          continue;
        }

        const daysLeft = getDaysLeft(task.dueDate);

        if (daysLeft > 0) {
          continue;
        }

        const notificationKey = task.id;

        if (
          typeof sentNotifications[notificationKey] === "number" &&
          now - sentNotifications[notificationKey] < DESKTOP_DEADLINE_NOTIFICATION_INTERVAL_MS
        ) {
          continue;
        }

        const notification = new window.Notification("Todo Flow | Deadline Task", {
          body:
            daysLeft < 0
              ? `${task.title} sudah lewat deadline. Project ${task.projectName}.`
              : `${task.title} masuk deadline hari ini. Project ${task.projectName}.`,
          tag: `deadline-${task.id}`,
        });

        notification.onclick = () => {
          window.focus();
        };

        nextNotifications[notificationKey] = now;
      }

      writeDesktopNotificationState(currentUser.id, nextNotifications);
    };

    notifyDueTasks();

    const intervalId = window.setInterval(
      notifyDueTasks,
      DESKTOP_DEADLINE_NOTIFICATION_INTERVAL_MS,
    );
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        notifyDueTasks();
      }
    };

    window.addEventListener("focus", notifyDueTasks);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", notifyDueTasks);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentUser, desktopNotificationPermission, tasks]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !currentUser?.telegramChatId ||
      !selectedProjectId ||
      selectedProjectDueSoonTasks.length === 0
    ) {
      return;
    }

    const storageKey = getTelegramRefreshNotificationStorageKey(currentUser.id, selectedProjectId);
    const lastSentAtText = window.localStorage.getItem(storageKey);
    const lastSentAt = lastSentAtText ? Number(lastSentAtText) : 0;

    if (
      Number.isFinite(lastSentAt) &&
      lastSentAt > 0 &&
      Date.now() - lastSentAt < TELEGRAM_REFRESH_NOTIFICATION_INTERVAL_MS
    ) {
      return;
    }

    const controller = new AbortController();

    void fetch("/api/notifications/telegram/workspace-refresh", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        projectId: selectedProjectId,
      }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json()) as {
            error?: string;
            detail?: string;
          };

          throw new Error(payload.detail || payload.error || "Failed to send Telegram reminder.");
        }

        window.localStorage.setItem(storageKey, String(Date.now()));
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        console.error("Failed to auto-send Telegram workspace reminder:", error);
      });

    return () => {
      controller.abort();
    };
  }, [currentUser?.id, currentUser?.telegramChatId, selectedProjectDueSoonTasks.length, selectedProjectId]);

  function addSubtaskToDraft() {
    const title = draft.subtaskInput.trim();

    if (!title) {
      return;
    }

    setDraft((current) => ({
      ...current,
      subtaskInput: "",
      subtasks: [
        ...normalizeSubtasks(current.subtasks),
        {
          id: `subtask-${crypto.randomUUID()}`,
          title,
          completed: false,
          assigneeId: subtaskAssigneeId,
        },
      ],
    }));
  }

  function removeDraftSubtask(subtaskId: string) {
    setDraft((current) => ({
      ...current,
      subtasks: normalizeSubtasks(current.subtasks).filter(
        (subtask) => subtask.id !== subtaskId,
      ),
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const payload = toPayload(draft);

    if (!payload.title) {
      setValidationMessage("Task title wajib diisi.");
      return;
    }

    if (!payload.projectId) {
      setValidationMessage("Project wajib dipilih.");
      return;
    }

    try {
      setIsSaving(true);
      setValidationMessage("");
      setRequestError("");

      const response = await fetch(
        editingTaskId ? `/api/workspace/tasks/${editingTaskId}` : "/api/workspace",
        {
          method: editingTaskId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const data = (await response.json()) as {
        task?: Task;
        error?: string;
        detail?: string;
        notificationWarning?: string;
      };

      if (!response.ok || !data.task) {
        throw new Error(data.detail || data.error || "Failed to save task.");
      }

      const task = normalizeTasks([data.task])[0];

      if (!task) {
        throw new Error("Invalid task response.");
      }

      setTasks((current) =>
        editingTaskId
          ? current.map((item) => (item.id === editingTaskId ? task : item))
          : [task, ...current],
      );

      if (data.notificationWarning) {
        setRequestError(`Task tersimpan, tapi notif Telegram gagal: ${data.notificationWarning}`);
        return;
      }

      resetDraft();
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Failed to save task.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleSubtask(taskId: string, subtaskId: string) {
    try {
      setRequestError("");
      const response = await fetch(
        `/api/workspace/tasks/${taskId}/subtasks/${subtaskId}`,
        {
          method: "PATCH",
        },
      );

      const data = (await response.json()) as { task?: Task; error?: string; detail?: string };

      if (!response.ok || !data.task) {
        throw new Error(data.detail || data.error || "Failed to toggle subtask.");
      }

      const task = normalizeTasks([data.task])[0];

      if (!task) {
        throw new Error("Invalid task response.");
      }

      setTasks((current) => current.map((item) => (item.id === taskId ? task : item)));
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Failed to toggle subtask.");
    }
  }

  function handleEdit(task: Task) {
    setDraft({
      title: task.title,
      description: task.description,
      dueDate: task.dueDate,
      priority: task.priority,
      projectId: task.projectId,
      assigneeId: task.assigneeId,
      status: task.status,
      subtaskInput: "",
      subtasks: normalizeSubtasks(task.subtasks),
    });
    setSubtaskAssigneeId(task.assigneeId);
    setEditingTaskId(task.id);
    setIsModalOpen(true);
    setValidationMessage("");
    setRequestError("");
  }

  async function handleDelete(taskId: string) {
    try {
      setRequestError("");
      const response = await fetch(`/api/workspace/tasks/${taskId}`, {
        method: "DELETE",
      });

      const data = (await response.json()) as { ok?: boolean; error?: string; detail?: string };

      if (!response.ok) {
        throw new Error(data.detail || data.error || "Failed to delete task.");
      }

      setTasks((current) => current.filter((task) => task.id !== taskId));

      if (editingTaskId === taskId) {
        resetDraft();
      }
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Failed to delete task.");
    }
  }

  function handleProjectEdit(project: WorkspaceProject) {
    setProjectDraft({
      name: project.name,
    });
    setEditingProjectId(project.id);
    setProjectValidationMessage("");
    setProjectRequestError("");
    setIsProjectModalOpen(true);
  }

  async function handleProjectSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!projectDraft.name.trim()) {
      setProjectValidationMessage("Project name wajib diisi.");
      return;
    }

    try {
      setIsProjectSaving(true);
      setProjectValidationMessage("");
      setProjectRequestError("");

      const response = await fetch(
        editingProjectId
          ? `/api/workspace/projects/${editingProjectId}`
          : "/api/workspace/projects",
        {
          method: editingProjectId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(projectDraft),
        },
      );

      const data = (await response.json()) as {
        project?: WorkspaceProject;
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.project) {
        throw new Error(data.detail || data.error || "Failed to save project.");
      }

      const nextProject = normalizeProjects([data.project])[0];

      if (!nextProject) {
        throw new Error("Invalid project response.");
      }

      setProjects((current) =>
        editingProjectId
          ? current.map((project) => (project.id === editingProjectId ? nextProject : project))
          : [...current, nextProject],
      );
      setSelectedProjectId(nextProject.id);
      setTasks((current) =>
        editingProjectId
          ? current.map((task) =>
              task.projectId === editingProjectId
                ? {
                    ...task,
                    category: nextProject.name,
                    projectName: nextProject.name,
                  }
                : task,
            )
          : current,
      );
      setDraft((current) => ({
        ...current,
        projectId: nextProject.id,
      }));
      resetProjectDraft();
    } catch (error) {
      setProjectRequestError(
        error instanceof Error ? error.message : "Failed to save project.",
      );
    } finally {
      setIsProjectSaving(false);
    }
  }

  async function handleProjectDelete(projectId: string) {
    try {
      setProjectRequestError("");
      const response = await fetch(`/api/workspace/projects/${projectId}`, {
        method: "DELETE",
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
      };

      if (!response.ok) {
        throw new Error(data.detail || data.error || "Failed to delete project.");
      }

      const remainingProjects = projects.filter((project) => project.id !== projectId);
      setProjects(remainingProjects);

      if (selectedProjectId === projectId) {
        setSelectedProjectId(remainingProjects[0]?.id || "");
      }

      resetProjectDraft();
    } catch (error) {
      setProjectRequestError(
        error instanceof Error ? error.message : "Failed to delete project.",
      );
    }
  }

  function handleUserEdit(user: WorkspaceUser) {
    setUserDraft({
      name: user.name,
      telegramNumber: user.telegramNumber,
      telegramChatId: user.telegramChatId,
      password: "",
      color: user.tone,
      roleId: user.roleId,
    });
    setEditingUserId(user.id);
    setUserValidationMessage("");
    setUserRequestError("");
    setIsUserModalOpen(true);
  }

  async function handleUserSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userDraft.name.trim()) {
      setUserValidationMessage("Nama user wajib diisi.");
      return;
    }

    if (!userDraft.telegramNumber.trim()) {
      setUserValidationMessage("Nomor Telegram wajib diisi.");
      return;
    }

    try {
      setIsUserSaving(true);
      setUserValidationMessage("");
      setUserRequestError("");

      const response = await fetch(
        editingUserId ? `/api/workspace/users/${editingUserId}` : "/api/workspace/users",
        {
          method: editingUserId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(userDraft),
        },
      );

      const data = (await response.json()) as {
        user?: WorkspaceUser;
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.user) {
        throw new Error(data.detail || data.error || "Failed to save user.");
      }

      const nextUser = normalizeUsers([data.user])[0];

      if (!nextUser) {
        throw new Error("Invalid user response.");
      }

      setUsers((current) =>
        editingUserId
          ? current.map((user) => (user.id === editingUserId ? nextUser : user))
          : [...current, nextUser],
      );
      setCurrentUser((current) =>
        current && nextUser.id === current.id
          ? {
              ...current,
              roleId: nextUser.roleId,
              role: nextUser.role,
              roleName: nextUser.roleName,
              permissions: nextUser.permissions,
              name: nextUser.name,
              initials: nextUser.initials,
              color: nextUser.tone,
              telegramNumber: nextUser.telegramNumber,
              telegramChatId: nextUser.telegramChatId,
            }
          : current,
      );
      setDraft((current) => ({
        ...current,
        assigneeId: current.assigneeId || nextUser.id,
      }));
      setSubtaskAssigneeId((current) => current || nextUser.id);
      resetUserDraft();
    } catch (error) {
      setUserRequestError(error instanceof Error ? error.message : "Failed to save user.");
    } finally {
      setIsUserSaving(false);
    }
  }

  async function handleUserDelete(userId: string) {
    try {
      setUserRequestError("");
      const response = await fetch(`/api/workspace/users/${userId}`, {
        method: "DELETE",
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
      };

      if (!response.ok) {
        throw new Error(data.detail || data.error || "Failed to delete user.");
      }

      setUsers((current) => current.filter((user) => user.id !== userId));
      setTasks((current) =>
        current.map((task) => ({
          ...task,
          assigneeId: task.assigneeId === userId ? "" : task.assigneeId,
          subtasks: task.subtasks.map((subtask) => ({
            ...subtask,
            assigneeId: subtask.assigneeId === userId ? "" : subtask.assigneeId,
          })),
        })),
      );
      resetUserDraft();
    } catch (error) {
      setUserRequestError(error instanceof Error ? error.message : "Failed to delete user.");
    }
  }

  function handleRoleEdit(role: WorkspaceRole) {
    setRoleDraft({
      name: role.name,
      description: role.description,
      baseRole: role.baseRole,
      permissions: role.permissions,
    });
    setEditingRoleId(role.id);
    setRoleValidationMessage("");
    setRoleRequestError("");
    setIsRoleModalOpen(true);
  }

  async function handleRoleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!roleDraft.name.trim()) {
      setRoleValidationMessage("Nama role wajib diisi.");
      return;
    }

    if (roleDraft.permissions.length === 0) {
      setRoleValidationMessage("Minimal pilih satu permission.");
      return;
    }

    try {
      setIsRoleSaving(true);
      setRoleValidationMessage("");
      setRoleRequestError("");

      const response = await fetch(
        editingRoleId ? `/api/workspace/roles/${editingRoleId}` : "/api/workspace/roles",
        {
          method: editingRoleId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(roleDraft),
        },
      );

      const data = (await response.json()) as {
        role?: WorkspaceRole;
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.role) {
        throw new Error(data.detail || data.error || "Failed to save role.");
      }

      const nextRole = normalizeRoles([data.role])[0];

      if (!nextRole) {
        throw new Error("Invalid role response.");
      }

      setRoles((current) =>
        editingRoleId
          ? current.map((role) => (role.id === editingRoleId ? nextRole : role))
          : [...current, nextRole],
      );
      setUsers((current) =>
        current.map((user) =>
          user.roleId === nextRole.id
            ? {
                ...user,
                role: nextRole.baseRole,
                roleName: nextRole.name,
                permissions: nextRole.permissions,
              }
            : user,
        ),
      );
      setCurrentUser((current) =>
        current && current.roleId === nextRole.id
          ? {
              ...current,
              role: nextRole.baseRole,
              roleName: nextRole.name,
              permissions: nextRole.permissions,
            }
          : current,
      );
      resetRoleDraft();
    } catch (error) {
      setRoleRequestError(error instanceof Error ? error.message : "Failed to save role.");
    } finally {
      setIsRoleSaving(false);
    }
  }

  async function handleRoleDelete(roleId: string) {
    try {
      setRoleRequestError("");
      const response = await fetch(`/api/workspace/roles/${roleId}`, {
        method: "DELETE",
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
      };

      if (!response.ok) {
        throw new Error(data.detail || data.error || "Failed to delete role.");
      }

      setRoles((current) => current.filter((role) => role.id !== roleId));
      if (editingRoleId === roleId) {
        resetRoleDraft();
      }
    } catch (error) {
      setRoleRequestError(error instanceof Error ? error.message : "Failed to delete role.");
    }
  }

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!authForm.telegramNumber.trim()) {
      setAuthError("Nomor Telegram wajib diisi.");
      return;
    }

    if (!authForm.password.trim()) {
      setAuthError("Password wajib diisi.");
      return;
    }

    if (!isLoginMode && !authForm.name.trim()) {
      setAuthError("Nama wajib diisi untuk register.");
      return;
    }

    if (!isLoginMode && !authForm.companyName.trim()) {
      setAuthError("Nama perusahaan wajib diisi untuk register.");
      return;
    }

    try {
      setIsAuthenticating(true);
      setAuthError("");

      const response = await fetch(isLoginMode ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(authForm),
      });

      const data = (await response.json()) as {
        user?: SessionUser;
        error?: string;
        detail?: string;
      };

      if (!response.ok || !data.user) {
        throw new Error(data.detail || data.error || "Failed to authenticate.");
      }

      setCurrentUser(normalizeSessionUser(data.user));
      setAuthForm(defaultAuthForm);
      await loadWorkspace();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Failed to authenticate.");
    } finally {
      setIsAuthenticating(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", {
      method: "POST",
    });
    setCurrentUser(null);
    setUsers([]);
    setProjects([]);
    setTasks([]);
  }

  if (isLoading) {
    return <WorkspaceSkeleton />;
  }

  if (!currentUser) {
    return (
      <AuthShell
        authForm={authForm}
        authError={authError}
        isAuthenticating={isAuthenticating}
        isLoginMode={isLoginMode}
        onSubmit={handleAuthSubmit}
        onChange={(field, value) =>
          setAuthForm((current) => ({
            ...current,
            [field]: value,
          }))
        }
        onToggleMode={() => {
          setIsLoginMode((current) => !current);
          setAuthError("");
        }}
      />
    );
  }

  return (
    <main className={isSidebarCollapsed ? "workspace-shell sidebar-collapsed" : "workspace-shell"}>
      <aside className="workspace-rail">
        <div className="workspace-railStack">
          {RAIL_ITEMS.map((item, index) => (
            <button
              key={item}
              type="button"
              className={index === 1 ? "workspace-railButton active" : "workspace-railButton"}
            >
              {item}
            </button>
          ))}
        </div>
      </aside>

      <aside className="workspace-sidebar">
        <div className="workspace-brand">
          <div className="workspace-brandMark">M</div>
          <div className="workspace-sidebarText">
            <p className="workspace-brandTitle">{activeProject?.name || "Projects"}</p>
            <p className="workspace-brandMeta">Project workspace</p>
          </div>
          <button
            type="button"
            className="workspace-collapseButton"
            onClick={() => setIsSidebarCollapsed((current) => !current)}
            aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isSidebarCollapsed ? "›" : "‹"}
          </button>
        </div>

        <nav className="workspace-nav">
          {WORKSPACE_ITEMS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setActiveView(item.label)}
              className={activeView === item.label ? "workspace-navItem active" : "workspace-navItem"}
            >
              <span className="workspace-navLead">
                <span className="workspace-navIcon">{item.icon}</span>
                <span>{item.label}</span>
              </span>
            </button>
          ))}
        </nav>

        <section className="workspace-section">
          <div className="workspace-sectionHeader">
            <span>Products</span>
            <span>+</span>
          </div>
          <div className="workspace-spaceList">
            {PRODUCT_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setActiveView(item.label)}
                className={activeView === item.label ? "workspace-spaceItem active" : "workspace-spaceItem"}
              >
                <span className="workspace-navLead">
                  <span className="workspace-navIcon">{item.icon}</span>
                  <span>{item.label}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="workspace-section">
          <div className="workspace-sectionHeader">
            <span>Spaces</span>
            {canManageProjects ? (
              <button
                type="button"
                className="workspace-sectionAction"
                onClick={openCreateProjectModal}
              >
                +
              </button>
            ) : null}
          </div>
          <div className="workspace-spaceList">
            {projects.map((project) => (
              <div key={project.id} className="workspace-spaceRow">
                <button
                  type="button"
                  onClick={() => setSelectedProjectId(project.id)}
                  className={
                    selectedProjectId === project.id
                      ? "workspace-spaceItem active"
                      : "workspace-spaceItem"
                  }
                >
                  <span>{project.name}</span>
                  <span>{project.openTaskCount}</span>
                </button>
                {canManageProjects ? (
                  <button
                    type="button"
                    className="workspace-spaceAction"
                    onClick={() => handleProjectEdit(project)}
                    aria-label={`Edit ${project.name}`}
                  >
                    •••
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        <div className="workspace-sidebarFooter">
          {currentWorkspaceUser ? (
            <div className="workspace-sessionCard">
              <Avatar user={currentWorkspaceUser} />
              <div className="workspace-sessionMeta">
                <span>{currentWorkspaceUser.name}</span>
                <span>{currentUser?.companyName || "No company"}</span>
                <span>{currentWorkspaceUser.telegramNumber || "No Telegram number"}</span>
                <span>
                  {currentWorkspaceUser.roleName} • Telegram:{" "}
                  {currentWorkspaceUser.telegramConnected ? "Connected" : "Not connected"}
                </span>
              </div>
            </div>
          ) : null}
          {currentUser && !currentUser.telegramChatId ? (
            <div className="workspace-connectCard">
              <span className="workspace-connectTitle">Connect Telegram bot</span>
              <span className="workspace-connectCode">
                {currentUser.telegramConnectCode || "Refresh setelah login ulang"}
              </span>
              <span className="workspace-connectHelp">
                Kirim
                {" "}
                <strong>
                  {currentUser.telegramConnectCode
                    ? `/connect ${currentUser.telegramConnectCode}`
                    : "/connect KODE_KAMU"}
                </strong>
                {" "}
                ke bot Telegram kamu.
              </span>
            </div>
          ) : null}
          <div className="workspace-connectCard">
            <span className="workspace-connectTitle">Desktop notification</span>
            <span className="workspace-connectCode">
              {desktopNotificationPermission === "granted"
                ? "Active"
                : desktopNotificationPermission === "denied"
                  ? "Blocked"
                  : desktopNotificationPermission === "unsupported"
                    ? "Unsupported"
                    : "Not enabled"}
            </span>
            <span className="workspace-connectHelp">
              {dueNowTasks.length > 0
                ? `${dueNowTasks.length} task kamu sedang due atau overdue.`
                : "Browser akan mengingatkan saat task kamu masuk deadline."}
            </span>
            {desktopNotificationPermission !== "granted" &&
            desktopNotificationPermission !== "unsupported" ? (
              <button
                type="button"
                className="workspace-ghostButton"
                onClick={handleEnableDesktopNotifications}
              >
                Enable Desktop Alert
              </button>
            ) : null}
            {desktopNotificationMessage ? (
              <span className="workspace-connectHelp">{desktopNotificationMessage}</span>
            ) : null}
          </div>
          <div className="workspace-statLine">
            <span>Open</span>
            <span>{openCount}</span>
          </div>
          <div className="workspace-statLine">
            <span>Done</span>
            <span>{doneCount}</span>
          </div>
          <div className="workspace-statLine">
            <span>Progress</span>
            <span>{completionRate}%</span>
          </div>
        </div>
      </aside>

      <section className="workspace-main">
        <header className="workspace-topbar">
          <div>
            <p className="workspace-crumb">
              {workspaceCrumb}
            </p>
            <h1 className="workspace-title">
              {activeView === "Home"
                ? `${activeProject?.name || "Project"} workspace`
                : activeView === "Dashboard"
                  ? `${activeProject?.name || "Project"} dashboard`
                  : `${activeView} workspace`}
            </h1>
          </div>

          <div className="workspace-topActions">
            <div className="workspace-searchWrap">
              <input
                value={searchQuery}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  startTransition(() => {
                    setSearchQuery(nextValue);
                  });
                }}
                placeholder="Search task, assignee, subtask"
                className="workspace-search"
              />
            </div>

            <select
              value={sortBy}
              onChange={(event) => {
                const nextValue = event.target.value as SortOption;
                startTransition(() => {
                  setSortBy(nextValue);
                });
              }}
              className="workspace-control"
            >
              <option value="Newest">Newest</option>
              <option value="Oldest">Oldest</option>
              <option value="Priority">Priority</option>
              <option value="Due soon">Due soon</option>
            </select>

            <button
              type="button"
              className="workspace-ghostButton"
              onClick={() => setActiveView("Users")}
            >
              Users
            </button>

            <button type="button" className="workspace-ghostButton" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </header>

        {activeView === "Home" ? (
          <section className="workspace-subbar">
            <div className="workspace-subbarLeft">
              <button
                type="button"
                className={canManageProjects ? "workspace-tab" : "workspace-tab muted"}
                onClick={openCreateProjectModal}
                disabled={!canManageProjects}
              >
                Add Channel
              </button>
              <button
                type="button"
                className={homeCanvas === "Board" ? "workspace-tab active" : "workspace-tab"}
                onClick={() => setHomeCanvas("Board")}
              >
                Board
              </button>
              <button
                type="button"
                className={homeCanvas === "List" ? "workspace-tab active" : "workspace-tab"}
                onClick={() => setHomeCanvas("List")}
              >
                List
              </button>
              <button
                type="button"
                className="workspace-tab"
                onClick={() => setActiveView("Dashboard")}
              >
                + View
              </button>
            </div>
            <div className="workspace-subbarRight">
              <span className={homeCanvas === "List" ? "workspace-miniIcon active" : "workspace-miniIcon"}>☰</span>
              <span className={homeCanvas === "Board" ? "workspace-miniIcon active" : "workspace-miniIcon"}>▥</span>
              <span className="workspace-miniIcon">◎</span>
              <span className="workspace-miniIcon">👥</span>
              {canManageTasks ? (
                <button
                  type="button"
                  className="workspace-primaryButton"
                  onClick={openCreateTaskModal}
                >
                  + Task
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {activeView === "Dashboard" ? (
          <section className="workspace-home">
            <div className="workspace-homeHero">
              <div>
                <p className="workspace-sectionEyebrow">Home</p>
                <h2 className="workspace-homeTitle">Welcome back, {currentUser?.name || "Team"}.</h2>
                <p className="workspace-homeText">
                  Ringkasan cepat untuk melihat apa yang masih hold, apa yang lagi jalan,
                  dan task mana yang paling butuh perhatian hari ini.
                </p>
              </div>
              <div className="workspace-homeStats">
                <HomeStatCard label="Open Tasks" value={openCount} />
                <HomeStatCard label="On Hold" value={holdTasks} />
                <HomeStatCard label="Due Soon" value={dueSoonCount} />
                <HomeStatCard label="My Tasks" value={myTasks.length} />
              </div>
            </div>

            <div className="workspace-homeGrid">
              <section className="workspace-homePanel workspace-chartPanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Status Pulse</p>
                    <h3 className="workspace-homePanelTitle">Task composition</h3>
                  </div>
                  <span className="workspace-homeMeta">{scopedTasks.length} tracked tasks</span>
                </div>
                {scopedTasks.length > 0 ? (
                  <DashboardDonutChart series={statusChartSeries} />
                ) : (
                  <div className="workspace-homeEmpty">Belum ada task untuk divisualisasikan.</div>
                )}
              </section>

              <section className="workspace-homePanel workspace-chartPanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Project Load</p>
                    <h3 className="workspace-homePanelTitle">Tasks by project</h3>
                  </div>
                  <span className="workspace-homeMeta">{projects.length} active spaces</span>
                </div>
                {projects.length > 0 ? (
                  <DashboardBarChart
                    categories={projectChartCategories}
                    series={projectChartSeries}
                  />
                ) : (
                  <div className="workspace-homeEmpty">Tambahkan project untuk melihat distribusi task.</div>
                )}
              </section>

              <section className="workspace-homePanel workspace-chartPanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Priority Mix</p>
                    <h3 className="workspace-homePanelTitle">Execution pressure</h3>
                  </div>
                  <span className="workspace-homeMeta">High to low priority balance</span>
                </div>
                {scopedTasks.length > 0 ? (
                  <DashboardAreaChart series={priorityTrendSeries} />
                ) : (
                  <div className="workspace-homeEmpty">Priority chart akan muncul setelah task pertama dibuat.</div>
                )}
              </section>

              <section className="workspace-homePanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Priority</p>
                    <h3 className="workspace-homePanelTitle">Need attention</h3>
                  </div>
                  <span className="workspace-homeMeta">{filteredTasks.length} items</span>
                </div>
                <div className="workspace-homeList">
                  {filteredTasks.slice(0, 4).map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      className="workspace-homeItem"
                      onClick={() => {
                        setActiveView("Home");
                        handleEdit(task);
                      }}
                    >
                      <div>
                        <p className="workspace-homeItemTitle">{task.title}</p>
                        <p className="workspace-homeItemMeta">
                          {task.projectName} • {task.status}
                        </p>
                      </div>
                      <span className={`workspace-statusChip ${getStatusTone(task.status)}`}>
                        {task.priority}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="workspace-homePanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Assigned</p>
                    <h3 className="workspace-homePanelTitle">My tasks</h3>
                  </div>
                  <span className="workspace-homeMeta">{myTasks.length} tasks</span>
                </div>
                <div className="workspace-homeList">
                  {myTasks.length > 0 ? (
                    myTasks.slice(0, 4).map((task) => (
                      <div key={task.id} className="workspace-homeItem static">
                        <div>
                          <p className="workspace-homeItemTitle">{task.title}</p>
                          <p className="workspace-homeItemMeta">
                            Due {formatDate(task.dueDate)} • {task.subtasks.length} subtasks
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="workspace-homeEmpty">No tasks assigned yet.</div>
                  )}
                </div>
              </section>
            </div>
          </section>
        ) : null}

        {activeView === "Home" ? (
        <section className="workspace-toolbar">
          <div className="workspace-pills">
            {STATUS_FILTER_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  startTransition(() => {
                    setStatusFilter(option);
                  });
                }}
                className={statusFilter === option ? "workspace-pill active" : "workspace-pill"}
              >
                {option}
              </button>
            ))}
          </div>

          <div className="workspace-summary">
            <span>{openCount} open</span>
            <span>{dueSoonCount} due soon</span>
            <span>{doneCount} done</span>
          </div>
        </section>
        ) : null}

        {activeView === "Home" && homeCanvas === "Board" ? (
        <section className="workspace-board">
          {groupedTasks.map((group) => (
            <div key={group.status} className="workspace-boardColumn">
              <div className="workspace-boardColumnHeader">
                <span className={`workspace-statusChip ${getStatusTone(group.status)}`}>
                  {group.status.toUpperCase()}
                </span>
                <span className="workspace-boardColumnCount">{group.tasks.length}</span>
              </div>

              <div className="workspace-boardStack">
                {group.tasks.length > 0 ? (
                  group.tasks.map((task) => {
                    const assignee = users.find((user) => user.id === task.assigneeId);
                    const subtasks = normalizeSubtasks(task.subtasks);
                    const completedSubtasks = subtasks.filter((subtask) => subtask.completed).length;

                    return (
                      <article key={task.id} className="workspace-boardCard">
                        <div className="workspace-boardCardTop">
                          <span className="workspace-boardProject">{task.projectName}</span>
                          <span className="workspace-boardPriority">{task.priority}</span>
                        </div>
                        <div>
                          <h3 className="workspace-boardTitle">{task.title}</h3>
                          <p className="workspace-boardMeta">
                            {task.description || "No description yet."}
                          </p>
                        </div>
                        <div className="workspace-boardDetails">
                          <span>Due {formatDate(task.dueDate)}</span>
                          <span>
                            Progress {subtasks.length > 0 ? `${completedSubtasks}/${subtasks.length}` : "-"}
                          </span>
                        </div>
                        <div className="workspace-boardFooter">
                          <div className="workspace-boardAssignee">
                            {assignee ? <Avatar user={assignee} /> : <span className="workspace-boardAvatarEmpty">?</span>}
                            <span>{assignee?.name || "Unassigned"}</span>
                          </div>
                          <div className="workspace-boardActions">
                            <button
                              type="button"
                              onClick={() => handleEdit(task)}
                              className="workspace-ghostButton"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(task.id)}
                              className="workspace-dangerButton"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="workspace-boardEmpty">No tasks in this column.</div>
                )}
              </div>
            </div>
          ))}
        </section>
        ) : null}

        {activeView === "Home" && homeCanvas === "List" ? (
        <section className="workspace-table">
          <div className="workspace-tableHead">
            <span>Name</span>
            <span>Assignee</span>
            <span>Priority</span>
            <span>Due date</span>
            <span>Status</span>
            <span>Progress</span>
            <span>Action</span>
          </div>

          {groupedTasks.map((group) => (
            <div key={group.status} className="workspace-group">
              <div className="workspace-groupHeader">
                <button
                  type="button"
                  className="workspace-groupToggle"
                  onClick={() =>
                    setCollapsedGroups((current) => ({
                      ...current,
                      [group.status]: !current[group.status],
                    }))
                  }
                >
                  <span className="workspace-groupChevron">
                    {collapsedGroups[group.status] ? "▸" : "▾"}
                  </span>
                  <span className={`workspace-statusChip ${getStatusTone(group.status)}`}>
                    {group.status.toUpperCase()}
                  </span>
                  <span className="workspace-groupCount">{group.tasks.length}</span>
                </button>
              </div>

              {!collapsedGroups[group.status] && group.tasks.length > 0 ? (
                group.tasks.map((task) => {
                  const assignee = users.find((user) => user.id === task.assigneeId);
                  const subtasks = normalizeSubtasks(task.subtasks);
                  const completedSubtasks = subtasks.filter((subtask) => subtask.completed).length;
                  const progressLabel =
                    subtasks.length > 0 ? `${completedSubtasks}/${subtasks.length}` : "-";

                  return (
                    <div key={task.id} className="workspace-row">
                      <div className="workspace-nameCell">
                        <div className="workspace-rowDot" />
                        <div>
                          <p className="workspace-rowTitle">{task.title}</p>
                          <p className="workspace-rowMeta">
                            {task.projectName}
                            {task.description ? ` • ${task.description}` : ""}
                          </p>
                          {subtasks.length > 0 ? (
                            <div className="workspace-subtaskList">
                              {subtasks.map((subtask) => (
                                <div key={subtask.id} className="workspace-subtaskLine">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleSubtask(task.id, subtask.id)}
                                    className="workspace-subtaskToggle"
                                  >
                                    <span
                                      className={
                                        subtask.completed
                                          ? "workspace-subtaskDot done"
                                          : "workspace-subtaskDot"
                                      }
                                    />
                                    <span
                                      className={
                                        subtask.completed
                                          ? "workspace-subtaskText done"
                                          : "workspace-subtaskText"
                                      }
                                    >
                                      {subtask.title}
                                    </span>
                                  </button>
                                  <span className="workspace-subtaskAssignee">
                                    {users.find((user) => user.id === subtask.assigneeId)?.name ||
                                      "Unassigned"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="workspace-assigneeCell">
                        {assignee ? <Avatar user={assignee} /> : <span>-</span>}
                      </div>

                      <div className="workspace-mutedCell">{task.priority}</div>
                      <div className="workspace-mutedCell">{formatDate(task.dueDate)}</div>
                      <div>
                        <span className={`workspace-statusChip ${getStatusTone(task.status)}`}>
                          {task.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="workspace-progressCell">{progressLabel}</div>
                      <div className="workspace-actionsCell">
                        <button
                          type="button"
                          onClick={() => handleEdit(task)}
                          className="workspace-ghostButton"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(task.id)}
                          className="workspace-dangerButton"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : !collapsedGroups[group.status] ? (
                <div className="workspace-emptyRow">No tasks in this group.</div>
              ) : null}
            </div>
          ))}
        </section>
        ) : null}

        {activeView === "Inbox" ? (
          <section className="workspace-home">
            <div className="workspace-homePanel">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Inbox</p>
                  <h3 className="workspace-homePanelTitle">Recent task activity</h3>
                </div>
                <span className="workspace-homeMeta">{inboxTasks.length} latest items</span>
              </div>
              <div className="workspace-homeList">
                {inboxTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className="workspace-homeItem"
                    onClick={() => {
                      setActiveView("Dashboard");
                      handleEdit(task);
                    }}
                  >
                    <div>
                      <p className="workspace-homeItemTitle">{task.title}</p>
                      <p className="workspace-homeItemMeta">
                        Updated {formatDate(task.updatedAt)} • {task.status}
                      </p>
                    </div>
                    <span className={`workspace-statusChip ${getStatusTone(task.status)}`}>
                      Open
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "My Tasks" ? (
          <section className="workspace-home">
            <div className="workspace-homePanel">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">My Tasks</p>
                  <h3 className="workspace-homePanelTitle">Assigned to {currentUser?.name || "you"}</h3>
                </div>
                <span className="workspace-homeMeta">{myTasks.length} tasks</span>
              </div>
              <div className="workspace-homeList">
                {myTasks.length > 0 ? (
                  myTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      className="workspace-homeItem"
                      onClick={() => {
                        setActiveView("Dashboard");
                        handleEdit(task);
                      }}
                    >
                      <div>
                        <p className="workspace-homeItemTitle">{task.title}</p>
                        <p className="workspace-homeItemMeta">
                          {task.projectName} • Due {formatDate(task.dueDate)}
                        </p>
                      </div>
                      <span className={`workspace-statusChip ${getStatusTone(task.status)}`}>
                        {task.status}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="workspace-homeEmpty">No task assigned to the primary user yet.</div>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "Replies" ? (
          <section className="workspace-home">
            <div className="workspace-homePanel">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Replies</p>
                  <h3 className="workspace-homePanelTitle">Subtasks needing response</h3>
                </div>
                <span className="workspace-homeMeta">{replyTasks.length} tasks</span>
              </div>
              <div className="workspace-homeList">
                {replyTasks.length > 0 ? (
                  replyTasks.map((task) => (
                    <div key={task.id} className="workspace-homeItem static">
                      <div>
                        <p className="workspace-homeItemTitle">{task.title}</p>
                        <p className="workspace-homeItemMeta">
                          {
                            normalizeSubtasks(task.subtasks).filter((subtask) => !subtask.completed)
                              .length
                          }{" "}
                          subtasks pending
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="workspace-homeEmpty">No pending replies right now.</div>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "Assigned" ? (
          <section className="workspace-home">
            <div className="workspace-homePanel">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Assigned</p>
                  <h3 className="workspace-homePanelTitle">All assigned tasks</h3>
                </div>
                <span className="workspace-homeMeta">{assignedTasks.length} tasks</span>
              </div>
              <div className="workspace-homeList">
                {assignedTasks.map((task) => {
                  const assignee = users.find((user) => user.id === task.assigneeId);

                  return (
                    <div key={task.id} className="workspace-homeItem static">
                      <div>
                        <p className="workspace-homeItemTitle">{task.title}</p>
                        <p className="workspace-homeItemMeta">
                          {assignee?.name || "Unassigned"} • {task.status}
                        </p>
                      </div>
                      {assignee ? <Avatar user={assignee} /> : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "Docs" ? (
          <section className="workspace-home">
            <div className="workspace-homePanel">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Docs</p>
                  <h3 className="workspace-homePanelTitle">Workspace documentation</h3>
                </div>
              </div>
              <div className="workspace-homeList">
                {docsItems.map((item) => (
                  <div key={item} className="workspace-homeItem static">
                    <div>
                      <p className="workspace-homeItemTitle">{item} handbook</p>
                      <p className="workspace-homeItemMeta">
                        Reference docs for this project workspace
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "Forms" ? (
          <section className="workspace-home">
            <div className="workspace-homeGrid">
              <section className="workspace-homePanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Forms</p>
                    <h3 className="workspace-homePanelTitle">Quick request forms</h3>
                  </div>
                </div>
                <div className="workspace-homeList">
                  {["Bug report", "Feature request", "QA handoff", "Deployment request"].map(
                    (item) => (
                      <div key={item} className="workspace-homeItem static">
                        <div>
                          <p className="workspace-homeItemTitle">{item}</p>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </section>
              <section className="workspace-homePanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Usage</p>
                    <h3 className="workspace-homePanelTitle">Current intake</h3>
                  </div>
                </div>
                <div className="workspace-homeEmpty">
                  Forms view is active. You can turn these into real DB-backed submissions next.
                </div>
              </section>
            </div>
          </section>
        ) : null}

        {activeView === "Whiteboards" ? (
          <section className="workspace-home">
            <div className="workspace-homePanel">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Whiteboards</p>
                  <h3 className="workspace-homePanelTitle">Planning boards</h3>
                </div>
              </div>
              <div className="workspace-homeList">
                {[
                  "Architecture flow",
                  `${activeProject?.name || "Project"} roadmap`,
                  "Release prep board",
                ].map((item) => (
                  <div key={item} className="workspace-homeItem static">
                    <div>
                      <p className="workspace-homeItemTitle">{item}</p>
                      <p className="workspace-homeItemMeta">Collaborative planning surface</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "Goals" ? (
          <section className="workspace-home">
            <div className="workspace-homeStats">
              {goalsSummary.map((goal) => (
                <HomeStatCard key={goal.label} label={goal.label} value={goal.value} />
              ))}
            </div>
            <div className="workspace-homePanel" style={{ marginTop: "1rem" }}>
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Goals</p>
                  <h3 className="workspace-homePanelTitle">Team execution status</h3>
                </div>
              </div>
              <div className="workspace-homeEmpty">
                Goal tracking sekarang menampilkan rangkuman task. Kalau mau, ini bisa
                disambungkan ke entity goals terpisah.
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "Users" ? (
          <section className="workspace-home workspace-usersView">
            <div className="workspace-homeHero workspace-usersHero">
              <div>
                <p className="workspace-sectionEyebrow">Users</p>
                <h2 className="workspace-homeTitle">Kelola user dan assignment role perusahaan.</h2>
                <p className="workspace-homeText">
                  Semua user di halaman ini hanya untuk company {currentUser.companyName}. Role
                  assignment sekarang memakai role custom per company, jadi permission tiap user
                  bisa dibedakan dengan lebih fleksibel.
                </p>
              </div>
              <div className="workspace-homeStats workspace-usersStats">
                <HomeStatCard label="Total Users" value={users.length} />
                <HomeStatCard
                  label="Role Ready"
                  value={users.filter((user) => user.roleId).length}
                />
                <HomeStatCard
                  label="Telegram Ready"
                  value={users.filter((user) => user.telegramConnected).length}
                />
                <HomeStatCard
                  label="Can Manage"
                  value={canManageUsers ? 1 : 0}
                />
              </div>
            </div>

            <div className="workspace-homeGrid workspace-usersGrid">
              <div className="workspace-homePanel workspace-usersPanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Assignment</p>
                    <h3 className="workspace-homePanelTitle">Current role access</h3>
                  </div>
                </div>
                <div className="workspace-homeList workspace-usersList">
                  <div className="workspace-homeItem static workspace-usersItem">
                    <div>
                      <p className="workspace-homeItemTitle">{currentUser.roleName}</p>
                      <p className="workspace-homeItemMeta">
                        {currentUser.companyName} • Base level {currentUser.role}
                      </p>
                      <p className="workspace-homeItemMeta">
                        {currentUser.permissions.length > 0
                          ? currentUser.permissions.map((permission) => PERMISSION_LABELS[permission]).join(" • ")
                          : "Belum ada permission aktif."}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="workspace-homePanel workspace-usersPanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Access</p>
                    <h3 className="workspace-homePanelTitle">Management gates</h3>
                  </div>
                </div>
                <div className="workspace-homeList workspace-usersList">
                  <div className="workspace-homeItem static workspace-usersItem">
                    <div>
                      <p className="workspace-homeItemTitle">{currentUser.name}</p>
                      <p className="workspace-homeItemMeta">
                        Users: {canManageUsers ? "Allowed" : "Read only"} • Roles:{" "}
                        {canManageRoles ? "Allowed" : "Read only"}
                      </p>
                      <p className="workspace-homeItemMeta">
                        Projects: {canManageProjects ? "Allowed" : "Read only"} • Tasks:{" "}
                        {canManageTasks ? "Allowed" : "Read only"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="workspace-homePanel workspace-usersPanel workspace-usersDirectory">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Directory</p>
                  <h3 className="workspace-homePanelTitle">User directory, role, and Telegram routing</h3>
                </div>
                {canManageUsers ? (
                  <button type="button" className="workspace-primaryButton" onClick={openCreateUserModal}>
                    + User
                  </button>
                ) : null}
              </div>
              <div className="workspace-homeList workspace-usersList">
                {users.map((user) => {
                  const total = tasks.filter((task) => task.assigneeId === user.id).length;
                  const assignedSubtasks = tasks.reduce(
                    (count, task) =>
                      count +
                      task.subtasks.filter((subtask) => subtask.assigneeId === user.id).length,
                    0,
                  );

                  return (
                    <div key={user.id} className="workspace-homeItem static workspace-usersItem">
                      <div>
                        <p className="workspace-homeItemTitle">{user.name}</p>
                        <p className="workspace-homeItemMeta">
                          {user.telegramNumber || "No Telegram number"} • {total} tasks •{" "}
                          {assignedSubtasks} subtasks
                        </p>
                        <p className="workspace-homeItemMeta">
                          Role: {user.roleName} •
                          {" "}
                          Telegram: {user.telegramConnected ? "Connected" : "Not connected"} • Chat ID:{" "}
                          {user.telegramChatId || "Belum diisi"} • Login:{" "}
                          {user.hasPassword ? "Ready" : "Belum diset"}
                        </p>
                      </div>
                      <div className="workspace-userActions">
                        <Avatar user={user} />
                        {canManageUsers ? (
                          <button
                            type="button"
                            onClick={() => handleUserEdit(user)}
                            className="workspace-ghostButton"
                          >
                            Edit
                          </button>
                        ) : null}
                        {canManageUsers ? (
                          <button
                            type="button"
                            onClick={() => handleUserDelete(user.id)}
                            className="workspace-dangerButton"
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === "Roles" ? (
          <section className="workspace-home workspace-usersView">
            <div className="workspace-homeHero workspace-usersHero">
              <div>
                <p className="workspace-sectionEyebrow">Roles</p>
                <h2 className="workspace-homeTitle">CRUD role dan permission matrix per company.</h2>
                <p className="workspace-homeText">
                  Setiap role di bawah ini hanya berlaku untuk company {currentUser.companyName}.
                  Kamu bisa buat role custom, pilih base access, lalu aktifkan permission yang
                  dibutuhkan tanpa mencampur data antar perusahaan.
                </p>
              </div>
              <div className="workspace-homeStats workspace-usersStats">
                <HomeStatCard label="Total Roles" value={roles.length} />
                <HomeStatCard label="System Roles" value={roles.filter((role) => role.isSystem).length} />
                <HomeStatCard label="Custom Roles" value={roles.filter((role) => !role.isSystem).length} />
                <HomeStatCard
                  label="Manage Roles"
                  value={canManageRoles ? 1 : 0}
                />
              </div>
            </div>

            <div className="workspace-homeGrid workspace-usersGrid">
              <div className="workspace-homePanel workspace-usersPanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Catalog</p>
                    <h3 className="workspace-homePanelTitle">Permission matrix</h3>
                  </div>
                </div>
                <div className="workspace-homeList workspace-usersList">
                  {(Object.keys(PERMISSION_LABELS) as PermissionKey[]).map((permission) => (
                    <div key={permission} className="workspace-homeItem static workspace-usersItem">
                      <div>
                        <p className="workspace-homeItemTitle">{PERMISSION_LABELS[permission]}</p>
                        <p className="workspace-homeItemMeta">
                          {roles
                            .filter((role) => role.permissions.includes(permission))
                            .map((role) => role.name)
                            .join(" • ") || "Belum dipakai role mana pun"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="workspace-homePanel workspace-usersPanel">
                <div className="workspace-homePanelHeader">
                  <div>
                    <p className="workspace-sectionEyebrow">Session</p>
                    <h3 className="workspace-homePanelTitle">Your current access</h3>
                  </div>
                </div>
                <div className="workspace-homeList workspace-usersList">
                  <div className="workspace-homeItem static workspace-usersItem">
                    <div>
                      <p className="workspace-homeItemTitle">{currentUser.roleName}</p>
                      <p className="workspace-homeItemMeta">
                        {currentUser.name} • Base level {currentUser.role}
                      </p>
                      <p className="workspace-homeItemMeta">
                        {canManageRoles
                          ? "Akun ini bisa CRUD role dan mengubah permission matrix."
                          : "Akun ini hanya bisa melihat permission matrix."}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="workspace-homePanel workspace-usersPanel workspace-usersDirectory">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">Directory</p>
                  <h3 className="workspace-homePanelTitle">Company roles and assignments</h3>
                </div>
                {canManageRoles ? (
                  <button type="button" className="workspace-primaryButton" onClick={openCreateRoleModal}>
                    + Role
                  </button>
                ) : null}
              </div>
              <div className="workspace-homeList workspace-usersList">
                {roles.map((role) => (
                  <div key={role.id} className="workspace-homeItem static workspace-usersItem">
                    <div>
                      <p className="workspace-homeItemTitle">
                        {role.name} {role.isSystem ? "• System" : "• Custom"}
                      </p>
                      <p className="workspace-homeItemMeta">
                        Base level: {role.baseRole} • {role.userCount} users
                      </p>
                      <p className="workspace-homeItemMeta">
                        {role.description || "Tanpa deskripsi"} •{" "}
                        {role.permissions.map((permission) => PERMISSION_LABELS[permission]).join(" • ")}
                      </p>
                    </div>
                    <div className="workspace-userActions">
                      {canManageRoles ? (
                        <button
                          type="button"
                          onClick={() => handleRoleEdit(role)}
                          className="workspace-ghostButton"
                        >
                          Edit
                        </button>
                      ) : null}
                      {canManageRoles ? (
                        <button
                          type="button"
                          onClick={() => handleRoleDelete(role.id)}
                          className="workspace-dangerButton"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {activeView !== "Home" &&
        activeView !== "Dashboard" &&
        activeView !== "Inbox" &&
        activeView !== "My Tasks" &&
        activeView !== "Replies" &&
        activeView !== "Assigned" &&
        activeView !== "Docs" &&
        activeView !== "Forms" &&
        activeView !== "Whiteboards" &&
        activeView !== "Goals" &&
        activeView !== "Timesheet" &&
        activeView !== "Users" &&
        activeView !== "Roles" ? (
          <section className="workspace-home">
            <div className="workspace-homePanel">
              <div className="workspace-homePanelHeader">
                <div>
                  <p className="workspace-sectionEyebrow">{activeView}</p>
                  <h3 className="workspace-homePanelTitle">{activeView} is coming next</h3>
                </div>
              </div>
              <div className="workspace-homeEmpty">
                Menu ini sudah bisa dipilih. Kalau kamu mau, saya bisa lanjut bikin halaman
                `{activeView}` benar-benar hidup juga.
              </div>
            </div>
          </section>
        ) : null}
      </section>

      {isModalOpen ? (
        <div className="workspace-modalOverlay" onClick={resetDraft}>
          <div
            className="workspace-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="workspace-modalHeader">
              <div className="workspace-modalTabs" aria-label="Task modal tabs">
                {MODAL_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={tab === "Task" ? "workspace-modalTab active" : "workspace-modalTab"}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="workspace-modalHeaderActions">
                <button type="button" className="workspace-modalIconButton" aria-label="Close">
                  ↘
                </button>
                <button
                  type="button"
                  onClick={resetDraft}
                  className="workspace-modalIconButton"
                  aria-label="Close task modal"
                >
                  ×
                </button>
              </div>
            </div>

            <form className="workspace-taskModalForm" onSubmit={handleSubmit}>
              <div className="workspace-taskModalBody">
                <div className="workspace-taskModalMeta">
                  <select
                    value={draft.projectId}
                    onChange={(event) => handleDraftChange("projectId", event.target.value)}
                    className="workspace-input workspace-modalCompactInput"
                  >
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={draft.priority}
                    onChange={(event) =>
                      handleDraftChange("priority", event.target.value as Priority)
                    }
                    className="workspace-input workspace-modalCompactInput"
                  >
                    <option value="Low">Low priority</option>
                    <option value="Medium">Medium priority</option>
                    <option value="High">High priority</option>
                  </select>
                </div>

                <div className="workspace-modalFieldBlock">
                  <label htmlFor={`${titleId}-title`} className="workspace-modalFieldLabel">
                    Task Name
                  </label>
                  <input
                    id={`${titleId}-title`}
                    value={draft.title}
                    onChange={(event) => handleDraftChange("title", event.target.value)}
                    placeholder="Enter task title"
                    className="workspace-input workspace-modalTitleInput"
                  />
                </div>

                <div className="workspace-modalFieldBlock">
                  <label
                    htmlFor={`${titleId}-description`}
                    className="workspace-modalFieldLabel"
                  >
                    Description
                  </label>
                  <textarea
                    id={`${titleId}-description`}
                    value={draft.description}
                    onChange={(event) => handleDraftChange("description", event.target.value)}
                    placeholder="Add description"
                    rows={3}
                    className="workspace-input workspace-modalDescription"
                  />
                </div>

                <div className="workspace-taskModalPills">
                  <label className="workspace-modalFieldPill">
                    <span>Status</span>
                    <select
                      value={draft.status}
                      onChange={(event) =>
                        handleDraftChange("status", event.target.value as TaskStatus)
                      }
                      className="workspace-modalFieldControl"
                    >
                      <option value="Hold">TO DO</option>
                      <option value="In Progress">IN PROGRESS</option>
                      <option value="Done">DONE</option>
                    </select>
                  </label>

                  <label className="workspace-modalFieldPill">
                    <span>Assignee</span>
                    <select
                      value={draft.assigneeId}
                      onChange={(event) => handleDraftChange("assigneeId", event.target.value)}
                      className="workspace-modalFieldControl"
                    >
                      <option value="">Unassigned</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="workspace-modalFieldPill">
                    <span>Due date</span>
                    <input
                      type="date"
                      value={draft.dueDate}
                      onChange={(event) => handleDraftChange("dueDate", event.target.value)}
                      className="workspace-modalFieldControl"
                    />
                  </label>

                  <label className="workspace-modalFieldPill">
                    <span>Priority</span>
                    <select
                      value={draft.priority}
                      onChange={(event) =>
                        handleDraftChange("priority", event.target.value as Priority)
                      }
                      className="workspace-modalFieldControl"
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </label>
                </div>

                <div className="workspace-taskModalSubtaskRow">
                  <div className="workspace-subtaskComposer">
                    <input
                      value={draft.subtaskInput}
                      onChange={(event) =>
                        handleDraftChange("subtaskInput", event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          addSubtaskToDraft();
                        }
                      }}
                      placeholder="Add subtask"
                      className="workspace-input workspace-modalSubtaskInput"
                    />
                    <select
                      value={subtaskAssigneeId}
                      onChange={(event) => setSubtaskAssigneeId(event.target.value)}
                      className="workspace-modalFieldControl workspace-modalSubtaskAssignee"
                    >
                      <option value="">Assign subtask</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={addSubtaskToDraft}
                      className="workspace-ghostButton workspace-modalSubtaskButton"
                    >
                      Add
                    </button>
                  </div>

                  {draft.subtasks.length > 0 ? (
                    <div className="workspace-subtaskDrafts">
                      {draft.subtasks.map((subtask) => (
                        <div key={subtask.id} className="workspace-subtaskDraft">
                          <span>
                            {subtask.title}
                            {subtask.assigneeId
                              ? ` • ${
                                  users.find((user) => user.id === subtask.assigneeId)?.name ||
                                  "Assigned"
                                }`
                              : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeDraftSubtask(subtask.id)}
                            className="workspace-subtaskRemove"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                {validationMessage ? (
                  <p className="workspace-validation">{validationMessage}</p>
                ) : null}
                {requestError ? <p className="workspace-validation">{requestError}</p> : null}
              </div>

              <div className="workspace-modalFooter">
                <button type="button" className="workspace-ghostButton workspace-modalTemplateButton">
                  Templates
                </button>

                <div className="workspace-modalFooterActions">
                  <span className="workspace-modalFooterNote">
                    {draft.subtasks.length} subtasks
                  </span>
                  <button
                    type="submit"
                    className="workspace-primaryButton workspace-modalSubmitButton"
                    disabled={isSaving}
                  >
                    {isSaving
                      ? "Saving..."
                      : editingTaskId
                        ? "Save Task"
                        : "Create Task"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {isProjectModalOpen ? (
        <div className="workspace-modalOverlay" onClick={resetProjectDraft}>
          <div className="workspace-modal workspace-projectModal" onClick={(event) => event.stopPropagation()}>
            <div className="workspace-modalHeader">
              <div>
                <p className="workspace-sectionEyebrow">Project</p>
                <h2 className="workspace-sectionTitle">
                  {editingProjectId ? "Edit project" : "Create project"}
                </h2>
              </div>
              <button
                type="button"
                onClick={resetProjectDraft}
                className="workspace-modalIconButton"
                aria-label="Close project modal"
              >
                ×
              </button>
            </div>

            <form className="workspace-taskModalForm" onSubmit={handleProjectSubmit}>
              <div className="workspace-taskModalBody">
                <div className="workspace-modalFieldBlock">
                  <label htmlFor={`${titleId}-project`} className="workspace-modalFieldLabel">
                    Project Name
                  </label>
                  <input
                    id={`${titleId}-project`}
                    value={projectDraft.name}
                    onChange={(event) =>
                      setProjectDraft({
                        name: event.target.value,
                      })
                    }
                    placeholder="PR"
                    className="workspace-input workspace-modalTitleInput"
                  />
                </div>

                {projectValidationMessage ? (
                  <p className="workspace-validation">{projectValidationMessage}</p>
                ) : null}
                {projectRequestError ? (
                  <p className="workspace-validation">{projectRequestError}</p>
                ) : null}
              </div>

              <div className="workspace-modalFooter">
                <div className="workspace-modalFooterActions">
                  {editingProjectId ? (
                    <button
                      type="button"
                      className="workspace-dangerButton"
                      onClick={() => handleProjectDelete(editingProjectId)}
                    >
                      Delete Project
                    </button>
                  ) : null}
                </div>
                <div className="workspace-modalFooterActions">
                  <button type="button" className="workspace-ghostButton" onClick={resetProjectDraft}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="workspace-primaryButton workspace-modalSubmitButton"
                    disabled={isProjectSaving}
                  >
                    {isProjectSaving
                      ? "Saving..."
                      : editingProjectId
                        ? "Save Project"
                        : "Create Project"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {isUserModalOpen ? (
        <div className="workspace-modalOverlay" onClick={resetUserDraft}>
          <div
            className="workspace-modal workspace-projectModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="workspace-modalHeader">
              <div>
                <p className="workspace-sectionEyebrow">User</p>
                <h2 className="workspace-sectionTitle">
                  {editingUserId ? "Edit user" : "Create user"}
                </h2>
              </div>
              <button
                type="button"
                onClick={resetUserDraft}
                className="workspace-modalIconButton"
                aria-label="Close user modal"
              >
                ×
              </button>
            </div>

            <form className="workspace-taskModalForm" onSubmit={handleUserSubmit}>
              <div className="workspace-taskModalBody">
                <div className="workspace-modalFieldBlock">
                  <label htmlFor={`${titleId}-user-name`} className="workspace-modalFieldLabel">
                    Name
                  </label>
                  <input
                    id={`${titleId}-user-name`}
                    value={userDraft.name}
                    onChange={(event) =>
                      setUserDraft((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Bayu"
                    className="workspace-input workspace-modalTitleInput"
                  />
                </div>

                <div className="workspace-modalFieldBlock">
                  <label htmlFor={`${titleId}-user-number`} className="workspace-modalFieldLabel">
                    Telegram Number
                  </label>
                  <input
                    id={`${titleId}-user-number`}
                    value={userDraft.telegramNumber}
                    onChange={(event) =>
                      setUserDraft((current) => ({
                        ...current,
                        telegramNumber: event.target.value,
                      }))
                    }
                    placeholder="+628123456789"
                    className="workspace-input workspace-modalTitleInput"
                  />
                </div>

                <div className="workspace-modalFieldBlock">
                  <label htmlFor={`${titleId}-user-chat`} className="workspace-modalFieldLabel">
                    Telegram Chat ID
                  </label>
                  <input
                    id={`${titleId}-user-chat`}
                    value={userDraft.telegramChatId}
                    onChange={(event) =>
                      setUserDraft((current) => ({
                        ...current,
                        telegramChatId: event.target.value,
                      }))
                    }
                    placeholder="Optional: 123456789"
                    className="workspace-input workspace-modalTitleInput"
                  />
                </div>

                <div className="workspace-taskModalPills">
                  <label className="workspace-modalFieldPill">
                    <span>Role</span>
                    <select
                      value={userDraft.roleId}
                      onChange={(event) =>
                        setUserDraft((current) => ({
                          ...current,
                          roleId: event.target.value,
                        }))
                      }
                      className="workspace-modalFieldControl"
                    >
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name} ({role.baseRole})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="workspace-modalFieldPill">
                    <span>Password</span>
                    <input
                      type="password"
                      value={userDraft.password}
                      onChange={(event) =>
                        setUserDraft((current) => ({
                          ...current,
                          password: event.target.value,
                        }))
                      }
                      placeholder={editingUserId ? "Leave blank to keep" : "At least 6 characters"}
                      className="workspace-modalFieldControl"
                    />
                  </label>

                  <label className="workspace-modalFieldPill">
                    <span>Color</span>
                    <input
                      value={userDraft.color}
                      onChange={(event) =>
                        setUserDraft((current) => ({
                          ...current,
                          color: event.target.value,
                        }))
                      }
                      placeholder="teal"
                      className="workspace-modalFieldControl"
                    />
                  </label>
                </div>

                {userValidationMessage ? (
                  <p className="workspace-validation">{userValidationMessage}</p>
                ) : null}
                {userRequestError ? <p className="workspace-validation">{userRequestError}</p> : null}
              </div>

              <div className="workspace-modalFooter">
                <div className="workspace-modalFooterActions">
                  {editingUserId ? (
                    <button
                      type="button"
                      className="workspace-dangerButton"
                      onClick={() => handleUserDelete(editingUserId)}
                    >
                      Delete User
                    </button>
                  ) : null}
                </div>

                <div className="workspace-modalFooterActions">
                  <button type="button" className="workspace-ghostButton" onClick={resetUserDraft}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="workspace-primaryButton workspace-modalSubmitButton"
                    disabled={isUserSaving}
                  >
                    {isUserSaving ? "Saving..." : editingUserId ? "Save User" : "Create User"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {isRoleModalOpen ? (
        <div className="workspace-modalOverlay" onClick={resetRoleDraft}>
          <div
            className="workspace-modal workspace-projectModal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="workspace-modalHeader">
              <div>
                <p className="workspace-sectionEyebrow">Role</p>
                <h2 className="workspace-sectionTitle">
                  {editingRoleId ? "Edit role" : "Create role"}
                </h2>
              </div>
              <button
                type="button"
                onClick={resetRoleDraft}
                className="workspace-modalIconButton"
                aria-label="Close role modal"
              >
                ×
              </button>
            </div>

            <form className="workspace-taskModalForm" onSubmit={handleRoleSubmit}>
              <div className="workspace-taskModalBody">
                <div className="workspace-modalFieldBlock">
                  <label htmlFor={`${titleId}-role-name`} className="workspace-modalFieldLabel">
                    Role Name
                  </label>
                  <input
                    id={`${titleId}-role-name`}
                    value={roleDraft.name}
                    onChange={(event) =>
                      setRoleDraft((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Project Coordinator"
                    className="workspace-input workspace-modalTitleInput"
                  />
                </div>

                <div className="workspace-modalFieldBlock">
                  <label htmlFor={`${titleId}-role-description`} className="workspace-modalFieldLabel">
                    Description
                  </label>
                  <input
                    id={`${titleId}-role-description`}
                    value={roleDraft.description}
                    onChange={(event) =>
                      setRoleDraft((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Role untuk operasional project dan assignment lintas tim."
                    className="workspace-input workspace-modalTitleInput"
                  />
                </div>

                <div className="workspace-taskModalPills">
                  <label className="workspace-modalFieldPill">
                    <span>Base level</span>
                    <select
                      value={roleDraft.baseRole}
                      onChange={(event) =>
                        setRoleDraft((current) => ({
                          ...current,
                          baseRole: event.target.value as RoleDraft["baseRole"],
                        }))
                      }
                      className="workspace-modalFieldControl"
                    >
                      <option value="MEMBER">Member</option>
                      <option value="ADMINISTRATOR">Administrator</option>
                      <option value="SUPERADMINISTRATOR">Superadministrator</option>
                    </select>
                  </label>
                </div>

                <div className="workspace-modalFieldBlock">
                  <label className="workspace-modalFieldLabel">Permissions</label>
                  <div className="workspace-homeList workspace-usersList">
                    {(Object.keys(PERMISSION_LABELS) as PermissionKey[]).map((permission) => {
                      const checked = roleDraft.permissions.includes(permission);

                      return (
                        <label key={permission} className="workspace-homeItem static workspace-usersItem">
                          <div>
                            <p className="workspace-homeItemTitle">{PERMISSION_LABELS[permission]}</p>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setRoleDraft((current) => ({
                                ...current,
                                permissions: checked
                                  ? current.permissions.filter((item) => item !== permission)
                                  : [...current.permissions, permission],
                              }))
                            }
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                {roleValidationMessage ? (
                  <p className="workspace-validation">{roleValidationMessage}</p>
                ) : null}
                {roleRequestError ? <p className="workspace-validation">{roleRequestError}</p> : null}
              </div>

              <div className="workspace-modalFooter">
                <div className="workspace-modalFooterActions">
                  {editingRoleId ? (
                    <button
                      type="button"
                      className="workspace-dangerButton"
                      onClick={() => handleRoleDelete(editingRoleId)}
                    >
                      Delete Role
                    </button>
                  ) : null}
                </div>

                <div className="workspace-modalFooterActions">
                  <button type="button" className="workspace-ghostButton" onClick={resetRoleDraft}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="workspace-primaryButton workspace-modalSubmitButton"
                    disabled={isRoleSaving}
                  >
                    {isRoleSaving ? "Saving..." : editingRoleId ? "Save Role" : "Create Role"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}

function AuthShell({
  authForm,
  authError,
  isAuthenticating,
  isLoginMode,
  onSubmit,
  onChange,
  onToggleMode,
}: {
  authForm: AuthForm;
  authError: string;
  isAuthenticating: boolean;
  isLoginMode: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onChange: (field: keyof AuthForm, value: string) => void;
  onToggleMode: () => void;
}) {
  return (
    <main className="auth-shell">
      <section className="auth-panel">
        <div className="auth-showcase">
          <div>
            <div className="auth-badge">Todo Flow</div>
            <p className="workspace-sectionEyebrow">Portfolio-Ready Product Build</p>
            <h1 className="auth-title">Multi-company task management app dengan arsitektur yang terasa production-ready.</h1>
            <p className="auth-copy">
              Project ini menunjukkan kombinasi product thinking, UI system, data modeling,
              role-based access, dan integrasi notifikasi Telegram dalam satu aplikasi Next.js.
            </p>
          </div>

          <div className="auth-proofGrid">
            <div className="auth-proofCard">
              <span className="auth-featureLabel">What Recruiters See</span>
              <strong>Full-stack ownership, bukan cuma CRUD biasa</strong>
              <p>
                Ada auth, multi-company isolation, role management, automation, notification flow,
                dan struktur API yang rapi.
              </p>
            </div>
            <div className="auth-proofCard">
              <span className="auth-featureLabel">Engineering Scope</span>
              <strong>Data model, UX, dan operational workflow</strong>
              <p>
                Kamu bisa menunjukkan kemampuan merancang schema Prisma, membangun dashboard, dan
                menghubungkan user workflow ke Telegram.
              </p>
            </div>
          </div>

          <div className="auth-storyList">
            <div className="auth-storyItem">
              <span>01</span>
              <p>Multi-company isolation dengan role hierarchy untuk use case internal tool yang lebih realistis.</p>
            </div>
            <div className="auth-storyItem">
              <span>02</span>
              <p>Task workflow terhubung ke Telegram, desktop alert, dan cron reminder agar terasa operasional.</p>
            </div>
            <div className="auth-storyItem">
              <span>03</span>
              <p>UI dashboard dibuat seperti product admin panel, bukan halaman CRUD mentah.</p>
            </div>
          </div>

          <div className="auth-featureList">
            <div className="auth-featureCard">
              <span className="auth-featureLabel">Multi Company</span>
              <strong>Company-scoped workspace + role hierarchy</strong>
              <p>Setiap perusahaan punya user, project, dan task sendiri dengan role terisolasi.</p>
            </div>
            <div className="auth-featureCard">
              <span className="auth-featureLabel">Automation</span>
              <strong>Telegram assignment dan deadline reminder</strong>
              <p>Task bisa memicu notifikasi desktop, refresh-triggered alerts, dan cron reminder.</p>
            </div>
            <div className="auth-featureCard">
              <span className="auth-featureLabel">Architecture</span>
              <strong>Next.js Route Handlers + Prisma migration flow</strong>
              <p>Project sudah punya struktur backend internal yang enak dipelihara dan di-deploy.</p>
            </div>
            <div className="auth-featureCard">
              <span className="auth-featureLabel">UI Direction</span>
              <strong>Intentional dashboard UI, bukan template polos</strong>
              <p>Sidebar workspace, compact admin screen, charts, dan task workflow dibuat konsisten.</p>
            </div>
          </div>
        </div>

        <div className="auth-card">
          <div className="auth-cardHeader">
            <div>
              <p className="workspace-sectionEyebrow">{isLoginMode ? "Sign In" : "Create Account"}</p>
              <h2 className="auth-cardTitle">
                {isLoginMode ? "Welcome back" : "Register your team access"}
              </h2>
            </div>

            <div className="auth-switch" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                className={isLoginMode ? "auth-switchButton active" : "auth-switchButton"}
                onClick={() => {
                  if (!isLoginMode) {
                    onToggleMode();
                  }
                }}
              >
                Login
              </button>
              <button
                type="button"
                className={!isLoginMode ? "auth-switchButton active" : "auth-switchButton"}
                onClick={() => {
                  if (isLoginMode) {
                    onToggleMode();
                  }
                }}
              >
                Register
              </button>
            </div>
          </div>

          <form className="auth-form" onSubmit={onSubmit}>
            {!isLoginMode ? (
              <label className="auth-field">
                <span className="auth-label">Company Name</span>
                <input
                  value={authForm.companyName}
                  onChange={(event) => onChange("companyName", event.target.value)}
                  placeholder="PT Contoh Teknologi"
                  className="workspace-input auth-input"
                />
              </label>
            ) : null}

            {!isLoginMode ? (
              <label className="auth-field">
                <span className="auth-label">Full Name</span>
                <input
                  value={authForm.name}
                  onChange={(event) => onChange("name", event.target.value)}
                  placeholder="Bayu Pratama"
                  className="workspace-input auth-input"
                />
              </label>
            ) : null}

            <label className="auth-field">
              <span className="auth-label">Telegram Number</span>
              <input
                value={authForm.telegramNumber}
                onChange={(event) => onChange("telegramNumber", event.target.value)}
                placeholder="+628123456789"
                className="workspace-input auth-input"
              />
            </label>

            {!isLoginMode ? (
              <label className="auth-field">
                <span className="auth-label">Telegram Chat ID</span>
                <input
                  value={authForm.telegramChatId}
                  onChange={(event) => onChange("telegramChatId", event.target.value)}
                  placeholder="Optional, isi jika sudah tahu"
                  className="workspace-input auth-input"
                />
              </label>
            ) : null}

            <label className="auth-field">
              <span className="auth-label">Password</span>
              <input
                type="password"
                value={authForm.password}
                onChange={(event) => onChange("password", event.target.value)}
                placeholder={isLoginMode ? "Enter your password" : "Minimal 6 karakter"}
                className="workspace-input auth-input"
              />
            </label>

            {authError ? <p className="workspace-validation">{authError}</p> : null}

            <button
              type="submit"
              className="workspace-primaryButton auth-submit"
              disabled={isAuthenticating}
            >
              {isAuthenticating
                ? "Please wait..."
                : isLoginMode
                  ? "Login To Workspace"
                  : "Create Account"}
            </button>
          </form>

          <div className="auth-footer">
            <span>{isLoginMode ? "Belum punya akun?" : "Sudah punya akun?"}</span>
            <button type="button" className="auth-inlineButton" onClick={onToggleMode}>
              {isLoginMode ? "Register sekarang" : "Masuk di sini"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

function DashboardDonutChart({ series }: { series: number[] }) {
  const options: ApexOptions = {
    chart: {
      type: "donut",
      background: "transparent",
      toolbar: {
        show: false,
      },
    },
    labels: ["Hold", "In Progress", "Done"],
    legend: {
      position: "bottom",
      labels: {
        colors: "#acacb4",
      },
    },
    dataLabels: {
      enabled: false,
    },
    stroke: {
      colors: ["#111113"],
    },
    colors: ["#b457de", "#f0b90b", "#2ecb92"],
    plotOptions: {
      pie: {
        donut: {
          size: "72%",
        },
      },
    },
    theme: {
      mode: "dark",
    },
  };

  return (
    <div className="workspace-chartWrap">
      <ApexChart options={options} series={series} type="donut" height={280} />
    </div>
  );
}

function DashboardBarChart({
  categories,
  series,
}: {
  categories: string[];
  series: number[];
}) {
  const options: ApexOptions = {
    chart: {
      type: "bar",
      background: "transparent",
      toolbar: {
        show: false,
      },
    },
    theme: {
      mode: "dark",
    },
    grid: {
      borderColor: "rgba(255,255,255,0.08)",
    },
    colors: ["#18b67a"],
    plotOptions: {
      bar: {
        borderRadius: 8,
        columnWidth: "46%",
      },
    },
    dataLabels: {
      enabled: false,
    },
    xaxis: {
      categories,
      labels: {
        style: {
          colors: "#7a7b84",
        },
      },
    },
    yaxis: {
      labels: {
        style: {
          colors: "#7a7b84",
        },
      },
    },
    tooltip: {
      theme: "dark",
    },
  };

  return (
    <div className="workspace-chartWrap">
      <ApexChart
        options={options}
        series={[{ name: "Tasks", data: series }]}
        type="bar"
        height={280}
      />
    </div>
  );
}

function DashboardAreaChart({ series }: { series: number[] }) {
  const options: ApexOptions = {
    chart: {
      type: "area",
      background: "transparent",
      toolbar: {
        show: false,
      },
      zoom: {
        enabled: false,
      },
    },
    theme: {
      mode: "dark",
    },
    colors: ["#f54291"],
    stroke: {
      curve: "smooth",
      width: 3,
    },
    fill: {
      type: "gradient",
      gradient: {
        opacityFrom: 0.45,
        opacityTo: 0.06,
      },
    },
    grid: {
      borderColor: "rgba(255,255,255,0.08)",
    },
    dataLabels: {
      enabled: false,
    },
    xaxis: {
      categories: ["High", "Medium", "Low"],
      labels: {
        style: {
          colors: "#7a7b84",
        },
      },
    },
    yaxis: {
      labels: {
        style: {
          colors: "#7a7b84",
        },
      },
    },
    tooltip: {
      theme: "dark",
    },
  };

  return (
    <div className="workspace-chartWrap">
      <ApexChart
        options={options}
        series={[{ name: "Tasks", data: series }]}
        type="area"
        height={280}
      />
    </div>
  );
}

function HomeStatCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="workspace-homeStat">
      <p className="workspace-homeStatLabel">{label}</p>
      <p className="workspace-homeStatValue">{value}</p>
    </article>
  );
}

function Avatar({
  user,
}: {
  user: Pick<WorkspaceUser, "initials" | "tone"> | Pick<SessionUser, "initials" | "color">;
}) {
  const tone = "tone" in user ? user.tone : user.color;
  return <span className={`workspace-avatar ${tone}`}>{user.initials}</span>;
}

function getStatusTone(status: TaskStatus) {
  if (status === "Hold") {
    return "hold";
  }

  if (status === "In Progress") {
    return "progress";
  }

  return "done";
}

function formatDate(value: string) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function getDaysLeft(value: string) {
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }

  const today = new Date();
  const dueDate = new Date(value);
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const dueStart = new Date(
    dueDate.getFullYear(),
    dueDate.getMonth(),
    dueDate.getDate(),
  ).getTime();

  return Math.round((dueStart - todayStart) / 86_400_000);
}

function getDesktopNotificationStorageKey(userId: string) {
  return `todo-flow:desktop-deadline-notifications:${userId}`;
}

function getTelegramRefreshNotificationStorageKey(userId: string, projectId: string) {
  return `todo-flow:telegram-workspace-refresh:${userId}:${projectId}`;
}

function readDesktopNotificationState(userId: string) {
  if (typeof window === "undefined") {
    return {} as Record<string, number>;
  }

  const rawValue = window.localStorage.getItem(getDesktopNotificationStorageKey(userId));

  if (!rawValue) {
    return {} as Record<string, number>;
  }

  try {
    const parsedValue = JSON.parse(rawValue) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsedValue).filter(
        ([, value]) => typeof value === "number" && Number.isFinite(value),
      ),
    ) as Record<string, number>;
  } catch {
    return {} as Record<string, number>;
  }
}

function writeDesktopNotificationState(userId: string, value: Record<string, number>) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(
    getDesktopNotificationStorageKey(userId),
    JSON.stringify(value),
  );
}

function WorkspaceSkeleton() {
  return (
    <main className="workspace-shell">
      <aside className="workspace-sidebar">
        <div className="workspace-skeletonBox h-16" />
        <div className="workspace-skeletonStack">
          <div className="workspace-skeletonBox h-10" />
          <div className="workspace-skeletonBox h-10" />
          <div className="workspace-skeletonBox h-10" />
        </div>
      </aside>

      <section className="workspace-main">
        <div className="workspace-skeletonBox h-22" />
        <div className="workspace-skeletonBox h-36" />
        <div className="workspace-skeletonBox h-[560px]" />
      </section>
    </main>
  );
}
