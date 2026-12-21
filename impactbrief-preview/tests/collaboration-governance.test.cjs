"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

let membershipManagementDecision;

test("load the workspace membership decision helper", async () => {
  const module = await import("../api/collaboration.mjs");
  membershipManagementDecision = module.membershipManagementDecision;
  assert.equal(typeof membershipManagementDecision, "function");
});

test("only the owner can manage memberships", () => {
  assert.deepEqual(membershipManagementDecision({
    actorRole: "admin", actorId: "admin-1", targetId: "member-1",
    targetRole: "editor", action: "remove"
  }), { ok: false, code: "owner_required" });
});

test("owner can assign administrator, editor and viewer roles", () => {
  for (const requestedRole of ["admin", "editor", "viewer"]) {
    assert.deepEqual(membershipManagementDecision({
      actorRole: "owner", actorId: "owner-1", targetId: "member-1",
      targetRole: "viewer", action: "role", requestedRole
    }), { ok: true });
  }
});

test("owner role cannot be granted through ordinary role editing", () => {
  assert.deepEqual(membershipManagementDecision({
    actorRole: "owner", actorId: "owner-1", targetId: "member-1",
    targetRole: "editor", action: "role", requestedRole: "owner"
  }), { ok: false, code: "invalid_role" });
});

test("the owner cannot change or remove their own account", () => {
  assert.deepEqual(membershipManagementDecision({
    actorRole: "owner", actorId: "owner-1", targetId: "owner-1",
    targetRole: "owner", action: "remove"
  }), { ok: false, code: "cannot_manage_self" });
});

test("an owner membership cannot be changed or removed", () => {
  assert.deepEqual(membershipManagementDecision({
    actorRole: "owner", actorId: "owner-1", targetId: "owner-2",
    targetRole: "owner", action: "role", requestedRole: "admin"
  }), { ok: false, code: "owner_is_protected" });
});

test("owner can remove a non-owner member", () => {
  assert.deepEqual(membershipManagementDecision({
    actorRole: "owner", actorId: "owner-1", targetId: "member-1",
    targetRole: "editor", action: "remove"
  }), { ok: true });
});


let validateWorkspaceBackupPayload;

test("load the same-workspace backup validator", async () => {
  const module = await import("../api/collaboration.mjs");
  validateWorkspaceBackupPayload = module.validateWorkspaceBackupPayload;
  assert.equal(typeof validateWorkspaceBackupPayload, "function");
});

test("valid workspace recovery payload is accepted for its original workspace", () => {
  const backup = {
    format: "impactbrief-workspace-backup",
    schemaVersion: 1,
    exportedAt: "2026-12-21T05:00:00.000Z",
    workspace: { id: "11111111-1111-4111-8111-111111111111", name: "Sample workspace" },
    sourceVersion: 7,
    state: { records: [], notes: [], tasks: [], review: null }
  };
  const result = validateWorkspaceBackupPayload(backup, backup.workspace.id);
  assert.equal(result.sourceVersion, 7);
  assert.deepEqual(result.state, { version: 5, records: [], notes: [], tasks: [], review: null });
});

test("workspace backup cannot be restored into a different workspace", () => {
  const backup = {
    format: "impactbrief-workspace-backup", schemaVersion: 1,
    exportedAt: "2026-12-21T05:00:00.000Z",
    workspace: { id: "11111111-1111-4111-8111-111111111111", name: "A" },
    sourceVersion: 1,
    state: { records: [], notes: [], tasks: [], review: null }
  };
  assert.throws(
    () => validateWorkspaceBackupPayload(backup, "22222222-2222-4222-8222-222222222222"),
    error => error.status === 400 && /different workspace/.test(error.message)
  );
});

test("backup validator rejects unknown versions and invalid workspace state", () => {
  const base = {
    format: "impactbrief-workspace-backup", schemaVersion: 1,
    exportedAt: "2026-12-21T05:00:00.000Z",
    workspace: { id: "11111111-1111-4111-8111-111111111111", name: "A" },
    sourceVersion: 1,
    state: { records: [], notes: [], tasks: [], review: null }
  };
  assert.throws(() => validateWorkspaceBackupPayload({ ...base, schemaVersion: 99 }, base.workspace.id), error => error.status === 400);
  assert.throws(() => validateWorkspaceBackupPayload({ ...base, state: { records: "not-an-array", notes: [], tasks: [] } }, base.workspace.id), error => error.status === 422);
});


let LOGICAL_BACKUP_TABLES;

test("logical database backup includes durable application tables but excludes sessions", async () => {
  const module = await import("../api/collaboration.mjs");
  LOGICAL_BACKUP_TABLES = module.LOGICAL_BACKUP_TABLES;
  assert.deepEqual(LOGICAL_BACKUP_TABLES.map(table => table.name), [
    "app_users",
    "platform_admins",
    "workspaces",
    "workspace_memberships",
    "workspace_state",
    "workspace_invitations",
    "workspace_audit_events",
    "public_enquiries"
  ]);
  assert.equal(LOGICAL_BACKUP_TABLES.some(table => table.name === "app_sessions"), false);
});


let validatePublicEnquiry, validateEnquiryUpdate;
test("load public enquiry validation helpers", async () => {
  const module = await import("../api/collaboration.mjs");
  validatePublicEnquiry = module.validatePublicEnquiry;
  validateEnquiryUpdate = module.validateEnquiryUpdate;
  assert.equal(typeof validatePublicEnquiry, "function");
  assert.equal(typeof validateEnquiryUpdate, "function");
});
test("public walkthrough requests require consent and bounded organisation-level fields", () => {
  const input = {
    fullName: "  Ananya   Sharma ", workEmail: "ANANYA@EXAMPLE.ORG",
    organization: "  Example Foundation ", jobTitle: "Programme Director",
    organizationType: "foundation", programmeScale: "6-20",
    reportingFrequency: "monthly", primaryNeed: "evidence_quality",
    timeline: "within_3_months", consent: true
  };
  assert.deepEqual(validatePublicEnquiry(input), {
    fullName: "Ananya Sharma", workEmail: "ananya@example.org",
    organization: "Example Foundation", jobTitle: "Programme Director",
    organizationType: "foundation", programmeScale: "6-20",
    reportingFrequency: "monthly", primaryNeed: "evidence_quality", timeline: "within_3_months"
  });
  assert.throws(() => validatePublicEnquiry({...input, consent:false}), error => error.status === 400);
  assert.throws(() => validatePublicEnquiry({...input, organizationType:"unknown"}), error => error.status === 400);
  assert.throws(() => validatePublicEnquiry({...input, workEmail:"not-an-email"}), error => error.status === 400);
});
test("prospect inbox updates accept only known statuses and bounded internal notes", () => {
  assert.deepEqual(validateEnquiryUpdate({status:"qualified",internalNotes:"Fit for pilot; arrange walkthrough."}), {
    status:"qualified",internalNotes:"Fit for pilot; arrange walkthrough."
  });
  assert.throws(() => validateEnquiryUpdate({status:"approved",internalNotes:""}), error => error.status === 400);
  assert.throws(() => validateEnquiryUpdate({status:"new",internalNotes:"x".repeat(2001)}), error => error.status === 400);
});
