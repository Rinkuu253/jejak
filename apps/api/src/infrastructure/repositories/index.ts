import type { Repos, UnitOfWork } from "../../application/ports";
import { inScope, type Tx } from "../db/client";
import { assetImportRepository } from "./asset-import.repository";
import { auditRepository } from "./audit.repository";
import { assetRepository } from "./asset.repository";
import { bitlockerRepository } from "./bitlocker.repository";
import { dashboardRepository } from "./dashboard.repository";
import { documentRepository } from "./document.repository";
import { emailRepository } from "./email.repository";
import { employeeRepository } from "./employee.repository";
import { eventRepository } from "./event.repository";
import { historyRepository } from "./history.repository";
import { laptopModelRepository } from "./laptop-model.repository";
import { licenseRepository } from "./license.repository";
import { networkRepository } from "./network.repository";
import { knowledgeRepository } from "./knowledge.repository";
import { pmRepository } from "./pm.repository";
import { reportRepository } from "./report.repository";
import { roleRepository } from "./role.repository";
import { unitRepository } from "./unit.repository";
import { userRepository } from "./user.repository";

const repos = (tx: Tx): Repos => ({
  units: unitRepository(tx),
  roles: roleRepository(tx),
  users: userRepository(tx),
  assets: assetRepository(tx),
  events: eventRepository(tx),
  documents: documentRepository(tx),
  history: historyRepository(tx),
  dashboard: dashboardRepository(tx),
  imports: assetImportRepository(tx),
  pm: pmRepository(tx),
  kb: knowledgeRepository(tx),
  audits: auditRepository(tx),
  reports: reportRepository(tx),
  bitlocker: bitlockerRepository(tx),
  network: networkRepository(tx),
  employees: employeeRepository(tx),
  emails: emailRepository(tx),
  licenses: licenseRepository(tx),
  laptopModels: laptopModelRepository(tx),
});

export const unitOfWork: UnitOfWork = (session, work) =>
  inScope({ userId: session.userId, unitId: session.homeUnitId, allUnits: session.allUnits }, (tx) => work(repos(tx)));
