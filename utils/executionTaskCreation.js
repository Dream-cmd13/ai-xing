/**
 * Decide whether the current execution-board scope may create a task.
 * Employees and non-explicit managers create from their own department or one
 * of its ancestor OKR views; admins and explicit managers may also create in
 * departments they manage.
 */
export const canCreateExecutionTaskForScope = ({
  hasCreatePermission,
  isAdmin,
  isManager,
  canManageSelectedDepartment,
  isSelectedDepartmentSelfOrAncestor,
}) => {
  if (!hasCreatePermission) return false;
  if (isAdmin) return canManageSelectedDepartment;
  if (isManager) return canManageSelectedDepartment || isSelectedDepartmentSelfOrAncestor;
  return isSelectedDepartmentSelfOrAncestor;
};

/**
 * Employees (and managers opening an ancestor OKR they do not manage) may
 * open task creation from an ancestor OKR view, but the persisted task must
 * still belong to their own department. Admins and managers acting within a
 * managed department use the selected department.
 */
export const resolveExecutionTaskCreationDepartmentId = ({
  isAdmin,
  isManager,
  selectedDepartmentId,
  currentDepartmentId,
  canManageSelectedDepartment = true,
}) => {
  if (isAdmin || (isManager && canManageSelectedDepartment)) {
    return selectedDepartmentId || currentDepartmentId;
  }
  return currentDepartmentId;
};
