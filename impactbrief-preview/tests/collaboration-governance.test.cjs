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
