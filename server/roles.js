// Who can do what inside a business. Change a list here to change a permission.
const ALL_ROLES = ['manager', 'receptionist', 'worker', 'marketing', 'viewer'];
const CAN = {
  clientsRead:   ['owner', 'manager', 'receptionist', 'worker', 'viewer'], // worker: only clients assigned to them
  clientsWrite:  ['owner', 'manager', 'receptionist', 'worker'],
  assign:        ['owner', 'manager', 'receptionist'],                      // hand clients to team members
  deleteClient:  ['owner', 'manager'],
  bookingsRead:  ['owner', 'manager', 'receptionist', 'worker', 'viewer'],
  bookingsWrite: ['owner', 'manager', 'receptionist', 'worker'],
  vault:         ['owner', 'manager', 'marketing'],                         // knowledge vault and events
  team:          ['owner', 'manager'],                                      // add and remove people
};
const STAFF = ['owner', ...ALL_ROLES];
module.exports = { ALL_ROLES, CAN, STAFF };
