import api from "./api";

function farmParams(farmId) {
  return farmId ? { farm_id: farmId } : {};
}

export async function getStaff(farmId) {
  const response = await api.get("/staff", {
    params: farmParams(farmId),
  });

  return response.data;
}

export async function inviteStaff(data) {
  const response = await api.post("/staff/invitations", data);
  return response.data;
}

export async function resendStaffInvitation(userId, farmId) {
  const response = await api.post(
    `/staff/${userId}/resend-invitation`,
    farmParams(farmId),
  );

  return response.data;
}

export async function cancelStaffInvitation(userId, farmId) {
  const response = await api.delete(
    `/staff/${userId}/invitation`,
    {
      data: farmParams(farmId),
    },
  );

  return response.data;
}

export async function changeStaffRole(userId, role, farmId) {
  const response = await api.patch(`/staff/${userId}/role`, {
    role,
    ...farmParams(farmId),
  });

  return response.data;
}

export async function updateStaffStatus(
  userId,
  isActive,
  farmId,
) {
  const response = await api.patch(`/staff/${userId}/status`, {
    is_active: isActive,
    ...farmParams(farmId),
  });

  return response.data;
}