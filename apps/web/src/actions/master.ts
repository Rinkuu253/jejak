"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiWrite } from "@/lib/api";

export interface FormState { error?: string; notice?: string }

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const flag = (f: FormData, k: string) => f.get(k) === "on";

/** Creates (then opens the new row in its drawer) or updates. */
async function save(
  form: FormData,
  base: string,
  createdPath: (id: string) => string,
  body: Record<string, unknown>,
  doneNotice: string,
): Promise<FormState> {
  const id = str(form, "id");
  const res = id ? await apiWrite("PATCH", `${base}/${id}`, body) : await apiWrite<{ id: string }>("POST", base, body);
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  if (!id) redirect(createdPath((res.data as { id: string }).id));
  return { notice: doneNotice };
}

async function remove(form: FormData, base: string, page: string): Promise<FormState> {
  const res = await apiWrite("DELETE", `${base}/${str(form, "id")}`);
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(str(form, "back") || page);
}

// ---- users ----
export async function saveUserAction(_: FormState, f: FormData): Promise<FormState> {
  return save(
    f,
    "/master/users",
    (id) => `/users/${id}`,
    {
      fullName: str(f, "fullName"),
      username: str(f, "username"),
      email: str(f, "email"),
      department: str(f, "department"),
      password: str(f, "password") || undefined,
      roleId: str(f, "roleId"),
      unitId: str(f, "unitId"),
      active: flag(f, "active"),
    },
    "Perubahan pengguna disimpan",
  );
}
export async function deleteUserAction(_: FormState, f: FormData) {
  return remove(f, "/master/users", "/users");
}
export async function resetPasswordAction(_: FormState, f: FormData): Promise<FormState> {
  const res = await apiWrite<{ password: string }>("POST", `/master/users/${str(f, "id")}/reset-password`);
  if (!res.ok) return { error: res.error };
  return { notice: `Password sementara: ${res.data.password}` };
}

// ---- roles ----
export async function saveRoleAction(_: FormState, f: FormData): Promise<FormState> {
  return save(
    f,
    "/master/roles",
    (id) => `/roles?sel=${id}`,
    {
      name: str(f, "name"),
      description: str(f, "description"),
      allUnits: str(f, "scope") === "all",
      permissions: f.getAll("perm").map(String),
    },
    "Perubahan role disimpan",
  );
}
export async function deleteRoleAction(_: FormState, f: FormData) {
  return remove(f, "/master/roles", "/roles");
}

// ---- laptop brands & types ----
export async function saveLaptopModelAction(_: FormState, f: FormData): Promise<FormState> {
  return save(f, "/laptop-models", () => "/laptop-models", { brand: str(f, "brand"), name: str(f, "name"), note: str(f, "note") }, "Perubahan tipe disimpan");
}
export async function mergeLaptopModelAction(_: FormState, f: FormData): Promise<FormState> {
  const into = str(f, "intoId");
  if (!into) return { error: "Pilih tipe tujuan dulu" };
  const res = await apiWrite("POST", `/laptop-models/${str(f, "id")}/merge`, { intoId: into });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/laptop-models/${into}`);
}
export async function deleteLaptopModelAction(_: FormState, f: FormData) {
  return remove(f, "/laptop-models", "/laptop-models");
}

// ---- MAC addresses ----
export async function saveMacAction(_: FormState, f: FormData): Promise<FormState> {
  return save(
    f,
    "/network",
    () => "/network",
    { mac: str(f, "mac"), host: str(f, "host"), unitId: str(f, "unitId") || undefined, adapter: str(f, "adapter"), ip: str(f, "ip"), note: str(f, "note") },
    "Perubahan MAC disimpan",
  );
}
export async function deleteMacAction(_: FormState, f: FormData) {
  return remove(f, "/network", "/network");
}

// ---- office email accounts ----
export async function saveEmailAction(_: FormState, f: FormData): Promise<FormState> {
  return save(
    f,
    "/emails",
    () => "/emails",
    {
      address: str(f, "address"),
      kind: str(f, "kind"),
      unitId: str(f, "unitId") || undefined,
      employeeId: str(f, "employeeId"),
      picName: str(f, "picName"),
      picDepartment: str(f, "picDepartment"),
      note: str(f, "note"),
      active: flag(f, "active"),
    },
    "Perubahan email disimpan",
  );
}
export async function deleteEmailAction(_: FormState, f: FormData) {
  return remove(f, "/emails", "/emails");
}

// ---- licences ----
export async function saveLicenseAction(_: FormState, f: FormData): Promise<FormState> {
  return save(
    f,
    "/licenses",
    (id) => `/licenses/${id}`,
    {
      name: str(f, "name"),
      vendor: str(f, "vendor"),
      target: str(f, "target") || undefined,
      unitId: str(f, "unitId") || undefined,
      seats: Number(str(f, "seats")),
      startDate: str(f, "startDate"),
      expiresAt: str(f, "expiresAt"),
      contractNo: str(f, "contractNo"),
      note: str(f, "note"),
    },
    "Perubahan lisensi disimpan",
  );
}
export async function assignLicenseAction(_: FormState, f: FormData): Promise<FormState> {
  const body = Object.fromEntries(["assetId", "emailId", "employeeId", "picName", "picDepartment"].map((k) => [k, str(f, k)]).filter(([, v]) => v));
  const res = await apiWrite("POST", `/licenses/${str(f, "id")}/assignments`, body);
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return {};
}
export async function releaseLicenseAction(_: FormState, f: FormData): Promise<FormState> {
  const [licenseId, assignmentId] = str(f, "id").split("/");
  const res = await apiWrite("DELETE", `/licenses/${licenseId}/assignments/${assignmentId}`);
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/licenses/${licenseId}`);
}
export async function deleteLicenseAction(_: FormState, f: FormData) {
  return remove(f, "/licenses", "/licenses");
}

// ---- employees ----
export async function saveEmployeeAction(_: FormState, f: FormData): Promise<FormState> {
  return save(
    f,
    "/employees",
    (id) => `/employees/${id}`,
    {
      fullName: str(f, "fullName"),
      employeeNo: str(f, "employeeNo"),
      department: str(f, "department"),
      jobTitle: str(f, "jobTitle"),
      unitId: str(f, "unitId") || undefined,
      note: str(f, "note"),
      active: flag(f, "active"),
    },
    "Perubahan karyawan disimpan",
  );
}
export async function mergeEmployeeAction(_: FormState, f: FormData): Promise<FormState> {
  const into = str(f, "intoId");
  if (!into) return { error: "Pilih karyawan tujuan dulu" };
  const res = await apiWrite("POST", `/employees/${str(f, "id")}/merge`, { intoId: into });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/employees/${into}`);
}
export async function deleteEmployeeAction(_: FormState, f: FormData) {
  return remove(f, "/employees", "/employees");
}

// ---- units ----
export async function saveUnitAction(_: FormState, f: FormData): Promise<FormState> {
  return save(
    f,
    "/master/units",
    (id) => `/units/${id}`,
    { name: str(f, "name"), code: str(f, "code"), note: str(f, "note"), active: flag(f, "active") },
    "Perubahan unit disimpan",
  );
}
export async function deleteUnitAction(_: FormState, f: FormData) {
  return remove(f, "/master/units", "/units");
}
