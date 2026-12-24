const tauri = window.__TAURI__;
const invoke = tauri?.core?.invoke;
const listen = tauri?.event?.listen;

const title = document.querySelector('#title');
const detail = document.querySelector('#detail');
const pulse = document.querySelector('#pulse');
const workspace = document.querySelector('#workspace');
const error = document.querySelector('#error');
const download = document.querySelector('#download');
const choose = document.querySelector('#choose');
const retry = document.querySelector('#retry');
const logs = document.querySelector('#logs');
const update = document.querySelector('#update');
const version = document.querySelector('#version');
const macosTitlebar = document.querySelector('#macos-titlebar-drag-region');

macosTitlebar.hidden = window.__QWEN_CODE_MACOS_TITLEBAR__ !== true;

let currentWorkspace = '';
let currentError = '';
let currentErrorKind = null;
let snapshotOverrideStatus;
let updateVersion;

function setWorkspace(path) {
  workspace.hidden = !path;
  workspace.textContent = path || '';
}

function setStatus(
  kind,
  heading,
  message,
  failure = '',
  { showDownload = false } = {},
) {
  document.body.dataset.state = kind;
  title.textContent = heading;
  detail.textContent = message;
  pulse.className = `pulse ${kind === 'starting' ? '' : kind}`;
  error.style.display = failure ? 'block' : 'none';
  error.textContent = failure;
  download.hidden = !showDownload;
  retry.hidden = kind !== 'error';
  choose.hidden = kind === 'starting';
  choose.disabled = kind === 'starting';
  choose.classList?.toggle('primary', !showDownload);
  update.hidden = showDownload || !updateVersion;
  setWorkspace(kind === 'starting' ? '' : currentWorkspace);
}

function isRosettaMismatch() {
  return currentErrorKind === 'rosetta-mismatch';
}

function showFailure(message, kind = 'generic') {
  currentError = message;
  currentErrorKind = kind;
  if (isRosettaMismatch()) {
    setStatus(
      'error',
      'Intel version installed on Apple Silicon',
      'This Intel (x64) build of 10Router is running under Rosetta 2 and could not start. Download and install the Apple Silicon (arm64) version instead. The release page links the current installers; choose the Apple Silicon (arm64) one.',
      message,
      { showDownload: true },
    );
    return;
  }
  setStatus(
    'error',
    '10Router could not start',
    'Review the details, open the log, or choose another workspace.',
    message,
  );
}

async function chooseWorkspace() {
  if (!invoke) return;
  snapshotOverrideStatus = 'starting';
  currentError = '';
  currentErrorKind = null;
  setStatus(
    'starting',
    'Opening workspace',
    'Starting the bundled 10Router runtime…',
  );
  try {
    const path = await invoke('choose_workspace');
    if (path) currentWorkspace = path;
    else
      setStatus('idle', 'Choose another workspace', 'No folder was selected.');
  } catch (failure) {
    currentErrorKind = null;
    setStatus(
      'error',
      'Workspace could not start',
      'Review the details or open the desktop log.',
      String(failure),
    );
  }
}

async function retryRuntime() {
  if (!invoke) return;
  snapshotOverrideStatus = 'starting';
  currentErrorKind = null;
  setStatus(
    'starting',
    'Restarting 10Router',
    'Checking the bundled runtime and workspace…',
  );
  try {
    await invoke('restart_runtime');
  } catch (failure) {
    currentErrorKind = null;
    setStatus(
      'error',
      '10Router could not restart',
      'Review the details or choose another workspace.',
      String(failure),
    );
  }
}

async function installUpdate() {
  if (!invoke) return;
  update.disabled = true;
  update.textContent = `Installing ${updateVersion || 'update'}…`;
  try {
    await invoke('install_update');
  } catch (failure) {
    currentErrorKind = null;
    setStatus(
      'error',
      'Update failed',
      '10Router remains usable. Try again or update manually.',
      String(failure),
    );
  } finally {
    update.disabled = false;
    update.textContent = 'Install update';
  }
}

async function openDownloadPage() {
  if (!invoke) return;
  try {
    await invoke('open_download_page');
  } catch (failure) {
    const failureText = String(failure);
    setStatus(
      'error',
      'Download page could not open',
      'The release address is included in the details below.',
      currentError ? `${currentError}\n\n${failureText}` : failureText,
      { showDownload: isRosettaMismatch() },
    );
  }
}

async function openLogs() {
  if (!invoke) return;
  try {
    await invoke('open_logs');
  } catch (failure) {
    const failureText = String(failure);
    setStatus(
      'error',
      'Logs could not open',
      'Review the details or try again.',
      currentError ? `${currentError}\n\n${failureText}` : failureText,
      { showDownload: isRosettaMismatch() },
    );
  }
}

download.addEventListener('click', openDownloadPage);
choose.addEventListener('click', chooseWorkspace);
retry.addEventListener('click', retryRuntime);
logs.addEventListener('click', openLogs);
update.addEventListener('click', installUpdate);

async function initialize() {
  if (!invoke || !listen) {
    setStatus(
      'error',
      'Desktop bridge unavailable',
      'The packaged desktop bridge did not initialize.',
      'Restart 10Router.',
    );
    return;
  }

  await Promise.all([
    listen('runtime-starting', ({ payload }) => {
      snapshotOverrideStatus = 'starting';
      currentError = '';
      currentErrorKind = null;
      currentWorkspace = String(payload || '');
      setStatus(
        'starting',
        'Starting 10Router',
        'Launching the bundled runtime and checking its health…',
      );
    }),
    listen('runtime-failed', ({ payload }) => {
      snapshotOverrideStatus = 'failed';
      if (payload && typeof payload === 'object') {
        showFailure(String(payload.message ?? ''), payload.kind || 'generic');
      } else {
        showFailure(String(payload), 'generic');
      }
    }),
    listen('desktop-update-status', ({ payload }) => {
      if (payload?.status?.state !== 'ready') return;
      updateVersion = String(payload.status.version);
      update.hidden = download.hidden === false;
      update.textContent = `Install ${updateVersion}`;
    }),
  ]);

  const state = await invoke('bootstrap_state');
  version.textContent = `Desktop ${state.desktopVersion}`;
  currentWorkspace ||= String(state.workspace || '');
  if (snapshotOverrideStatus) {
    if (snapshotOverrideStatus === 'failed') setWorkspace(currentWorkspace);
    return;
  }
  if (state.status === 'starting') {
    setStatus(
      'starting',
      'Starting 10Router',
      'Launching the bundled runtime and checking its health…',
    );
  } else if (state.status === 'ready') {
    setStatus(
      'starting',
      'Loading 10Router',
      'Connecting to the local Web Shell…',
    );
  } else if (state.error) {
    showFailure(state.error, state.errorKind || 'generic');
  } else {
    setStatus(
      'idle',
      'Choose another workspace',
      'The automatic workspace did not start.',
    );
  }
}

initialize().catch((failure) => {
  setStatus(
    'error',
    'Desktop initialization failed',
    'Restart 10Router or inspect the desktop log.',
    String(failure),
  );
});
