import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { pinyin } from 'pinyin-pro';

dotenv.config();

function readEnvValue(name) {
  return (process.env[name] || '').trim();
}

function extractProjectRef(url) {
  const matched = url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co$/i);
  return matched ? matched[1] : null;
}

const supabaseUrl = readEnvValue('SUPABASE_URL') || readEnvValue('VITE_SUPABASE_URL');
const serviceRoleEnv = readEnvValue('SUPABASE_SERVICE_ROLE_KEY');
const publishableUrl = readEnvValue('VITE_SUPABASE_URL');
const publishableKey = readEnvValue('VITE_SUPABASE_PUBLISHABLE_KEY');
const defaultPassword = readEnvValue('DEFAULT_USER_PASSWORD') || '888888';

if (!supabaseUrl || !serviceRoleEnv) {
  console.error('❌ 缺少 SUPABASE_URL/VITE_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY 环境变量。');
  process.exit(1);
}

if (readEnvValue('SUPABASE_URL') && publishableUrl && readEnvValue('SUPABASE_URL') !== publishableUrl) {
  console.error('❌ 检测到 SUPABASE_URL 与 VITE_SUPABASE_URL 指向了不同项目，请在 .env 中只保留同一套配置。');
  process.exit(1);
}

const supabaseRef = extractProjectRef(supabaseUrl);
const publishableRef = publishableUrl ? extractProjectRef(publishableUrl) : null;

if (supabaseRef && publishableRef && supabaseRef !== publishableRef) {
  console.error('❌ 检测到 Supabase URL 存在项目不一致，请确认 .env 中没有重复或冲突的配置。');
  process.exit(1);
}

if (publishableKey && serviceRoleEnv && publishableKey === serviceRoleEnv) {
  console.error('❌ SUPABASE_SERVICE_ROLE_KEY 似乎配置成了前端公开 key，请改为 service role key。');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleEnv, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const USERS_TO_RESET = [
  { name: '刘欢', departmentName: 'IT部', role: 'Employee' },
];

function buildUsername(name) {
  return pinyin(name, { toneType: 'none', type: 'string' })
    .replace(/\s+/g, '')
    .toLowerCase();
}

function buildEmail(username) {
  return `${username}@app.local`;
}

function collectDepartmentEntries(items, parentPath = '') {
  const entries = [];

  for (const item of items || []) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' ? item.id : '';
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!id || !name) continue;

    const path = parentPath ? `${parentPath} / ${name}` : name;
    entries.push({ id, name, path });

    const children = Array.isArray(item.subDepartments)
      ? item.subDepartments
      : Array.isArray(item.sub_departments)
        ? item.sub_departments
        : [];

    entries.push(...collectDepartmentEntries(children, path));
  }

  return entries;
}

async function loadDepartmentMap() {
  const { data, error } = await supabase.from('departments').select('id, name, sub_departments');

  if (error) {
    throw new Error(`获取部门列表失败: ${error.message}`);
  }

  const departmentsByName = new Map();

  for (const department of data || []) {
    const entries = collectDepartmentEntries([
      {
        id: department.id,
        name: department.name,
        subDepartments: department.sub_departments || [],
      },
    ]);

    for (const entry of entries) {
      const matchedEntries = departmentsByName.get(entry.name) || [];
      matchedEntries.push(entry);
      departmentsByName.set(entry.name, matchedEntries);
    }
  }

  return departmentsByName;
}

function resolveDepartment(departmentName, departmentMap) {
  if (!departmentName) return null;

  const matchedEntries = departmentMap.get(departmentName) || [];
  if (matchedEntries.length === 0) {
    throw new Error(`部门不存在: ${departmentName}`);
  }

  if (matchedEntries.length > 1) {
    const paths = matchedEntries.map((item) => item.path).join('；');
    throw new Error(`部门名称重复，请改用唯一名称: ${departmentName}（匹配到: ${paths}）`);
  }

  return matchedEntries[0];
}

async function loadBusinessUser(username) {
  const { data, error } = await supabase
    .from('users')
    .select('id, username, name, role, department_id, auth_id')
    .eq('username', username)
    .limit(1);

  if (error) {
    throw new Error(`查询业务用户失败: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error(`业务用户不存在: ${username}（如未创建，请先用 batch-add-users.mjs 创建）`);
  }

  return data[0];
}

async function resetOneUser(user, departmentMap) {
  const name = (user.name || '').trim();
  const departmentName = (user.departmentName || '').trim();

  if (!name) {
    throw new Error('姓名不能为空。');
  }

  const username = buildUsername(name);
  const departmentEntry = resolveDepartment(departmentName, departmentMap);
  const businessUser = await loadBusinessUser(username);

  if (user.role && businessUser.role && user.role !== businessUser.role) {
    throw new Error(`角色不一致: 目标 ${user.role} / 实际 ${businessUser.role}`);
  }

  if (departmentEntry && businessUser.department_id && businessUser.department_id !== departmentEntry.id) {
    throw new Error(`部门不一致: 目标 ${departmentEntry.path} / 实际 ${businessUser.department_id}`);
  }

  if (!businessUser.auth_id) {
    throw new Error('该用户尚未绑定 Auth 账号（auth_id 为空），无法重置密码。');
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(businessUser.auth_id, {
    password: defaultPassword,
  });

  if (updateError) {
    throw new Error(`重置密码失败: ${updateError.message}`);
  }

  return {
    userId: businessUser.id,
    authId: businessUser.auth_id,
    username,
    name: businessUser.name,
    email: buildEmail(username),
    departmentName: departmentEntry?.path || departmentName || '未设置',
  };
}

async function main() {
  console.log(`🚀 开始重置用户密码，共 ${USERS_TO_RESET.length} 人`);
  console.log(`🔑 重置后密码: ${defaultPassword}`);

  const departmentMap = await loadDepartmentMap();
  const successResults = [];
  const failureResults = [];

  for (const user of USERS_TO_RESET) {
    try {
      const result = await resetOneUser(user, departmentMap);
      successResults.push(result);
      console.log(`✅ 重置成功: ${result.name} / ${result.username} / ${result.departmentName}`);
    } catch (error) {
      failureResults.push({
        name: user.name,
        reason: error instanceof Error ? error.message : String(error),
      });
      console.error(`❌ 重置失败: ${user.name} / ${failureResults.at(-1)?.reason}`);
    }
  }

  console.log('----------------------------------------');
  console.log(`完成。成功 ${successResults.length} 人，失败 ${failureResults.length} 人。`);
  console.log(`⚠️  请通过登录验证新密码是否生效，并将密码告知对应用户。`);

  if (failureResults.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`❌ 批量重置失败: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
