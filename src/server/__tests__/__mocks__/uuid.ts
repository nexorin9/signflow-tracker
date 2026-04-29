export const v4 = () => `mock_uuid_${Date.now()}_${Math.random().toString(36).substring(7)}`;
export default { v4 };