/**
 * @file Main.js
 * @description สะพานเชื่อมไร้รอยต่อสำหรับลิงก์ Google Apps Script เดิม
 * 1) doGet: แสดงผลระบบใหม่บน https://umd-ksr.vercel.app เต็มหน้าจอ
 * 2) doPost:
 *    - action = 'checkFolder': ตรวจสอบลิงก์โฟลเดอร์ปลายทางและสิทธิ์เขียนจากหน้าตั้งค่า UMD
 *    - action = 'trashByPrefix': ย้ายไฟล์เดิมของข้อย่อยที่ระบุลงถังขยะ Google Drive (กรณีศูนย์ลบไฟล์เดิมแล้วกดบันทึก)
 *    - default: รับไฟล์จากระบบใหม่ไปจัดเก็บลง Google Drive อัตโนมัติ รองรับโฟลเดอร์ซ้อนภาษาไทย (subFolders)
 *      และหากส่ง replacePrefix มาด้วย จะย้ายไฟล์เดิมของข้อเดียวกันในโฟลเดอร์ศูนย์นั้นลงถังขยะก่อนสร้างไฟล์ใหม่
 */

var DEFAULT_DRIVE_FOLDER_ID = '1wVwbI4I_5-90dycLVKANvqfjz4AZtK4I';

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('ระบบบริหารข้อมูลการดำเนินงานศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

function dummyDriveAuth() {
  DriveApp.getRootFolder();
}

function testNewDriveFolder() {
  var folder = DriveApp.getFolderById(DEFAULT_DRIVE_FOLDER_ID);
  Logger.log('DriveApp OK - Folder: ' + folder.getName());
}

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('DRIVE_UPLOAD_SECRET');
    if (!expectedSecret || payload.secret !== expectedSecret) {
      return jsonResponse({ ok: false, error: 'Unauthorized upload secret' });
    }

    var rootFolderId = payload.folderId || DEFAULT_DRIVE_FOLDER_ID;

    if (payload.action === 'checkFolder') {
      return handleCheckFolder(rootFolderId);
    }

    if (payload.action === 'trashByPrefix') {
      var rootForTrash = DriveApp.getFolderById(rootFolderId);
      var existingFolder = findExistingNestedFolders(rootForTrash, payload.subFolders || []);
      var trashed = existingFolder ? trashFilesByPrefix(existingFolder, payload.replacePrefix) : 0;
      return jsonResponse({ ok: true, trashedCount: trashed });
    }

    if (!payload.base64 || !payload.fileName) {
      return jsonResponse({ ok: false, error: 'Missing file payload' });
    }

    var rootFolder = DriveApp.getFolderById(rootFolderId);
    var targetFolder = rootFolder;
    if (Array.isArray(payload.subFolders) && payload.subFolders.length > 0) {
      targetFolder = getOrCreateNestedFolders(rootFolder, payload.subFolders);
    } else {
      targetFolder = getOrCreateSubFolder(rootFolder, payload.subFolder || 'general');
    }

    var trashedOld = 0;
    if (payload.replacePrefix) {
      trashedOld = trashFilesByPrefix(targetFolder, payload.replacePrefix);
    }

    var cleanFileName = sanitizeDriveName(payload.fileName, 140) || ('file_' + Date.now());
    var bytes = Utilities.base64Decode(payload.base64);
    var blob = Utilities.newBlob(bytes, payload.mimeType || 'application/octet-stream', cleanFileName);
    var file = targetFolder.createFile(blob);

    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {
      // กรณีบัญชีองค์กรจำกัดการแชร์สาธารณะ ให้ใช้สิทธิ์ตามโฟลเดอร์แม่แทน
    }

    return jsonResponse({
      ok: true,
      fileId: file.getId(),
      folderName: targetFolder.getName(),
      fileName: cleanFileName,
      trashedOld: trashedOld,
      url: 'https://drive.google.com/file/d/' + file.getId() + '/view',
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function handleCheckFolder(folderId) {
  var scriptEmail = '';
  try {
    scriptEmail = Session.getEffectiveUser().getEmail() || '';
  } catch (e) {
    scriptEmail = '';
  }
  try {
    var folder = DriveApp.getFolderById(folderId);
    var folderName = folder.getName();
    var canWrite = true;
    var permLabel = 'UNKNOWN';
    if (scriptEmail) {
      try {
        var perm = folder.getAccess(scriptEmail);
        permLabel = String(perm);
        canWrite = perm === DriveApp.Permission.OWNER || perm === DriveApp.Permission.EDIT;
      } catch (permErr) {
        canWrite = true;
      }
    }
    return jsonResponse({
      ok: canWrite,
      folderId: folder.getId(),
      folderName: folderName,
      scriptEmail: scriptEmail,
      canWrite: canWrite,
      permission: permLabel,
      error: canWrite
        ? undefined
        : 'พบโฟลเดอร์ "' + folderName + '" แต่บัญชีสคริปต์ (' + scriptEmail + ') มีสิทธิ์เพียงอ่าน กรุณาแชร์สิทธิ์ผู้แก้ไข (Editor) ให้บัญชีนี้ก่อน',
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      scriptEmail: scriptEmail,
      error:
        'ไม่พบโฟลเดอร์หรือบัญชีสคริปต์' +
        (scriptEmail ? ' (' + scriptEmail + ')' : '') +
        ' ไม่มีสิทธิ์เข้าถึง กรุณาตรวจสอบลิงก์และแชร์สิทธิ์ผู้แก้ไข (Editor) ให้บัญชีนี้',
    });
  }
}

function sanitizeDriveName(name, maxLen) {
  return String(name || '')
    .replace(/[\/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen || 120);
}

function getOrCreateSubFolder(parentFolder, folderName) {
  var cleanName = sanitizeDriveName(folderName, 120) || 'general';
  var iter = parentFolder.getFoldersByName(cleanName);
  if (iter.hasNext()) return iter.next();
  return parentFolder.createFolder(cleanName);
}

function getOrCreateNestedFolders(rootFolder, folderNames) {
  var current = rootFolder;
  for (var i = 0; i < folderNames.length; i++) {
    var segment = sanitizeDriveName(folderNames[i], 120);
    if (!segment) continue;
    current = getOrCreateSubFolder(current, segment);
  }
  return current;
}

function findExistingNestedFolders(rootFolder, folderNames) {
  var current = rootFolder;
  if (!Array.isArray(folderNames) || folderNames.length === 0) return null;
  for (var i = 0; i < folderNames.length; i++) {
    var segment = sanitizeDriveName(folderNames[i], 120);
    if (!segment) continue;
    var iter = current.getFoldersByName(segment);
    if (!iter.hasNext()) return null;
    current = iter.next();
  }
  return current;
}

function trashFilesByPrefix(folder, rawPrefix) {
  var prefix = sanitizeDriveName(rawPrefix, 60);
  if (!prefix) return 0;
  var count = 0;
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    try {
      if (String(f.getName() || '').indexOf(prefix) === 0) {
        f.setTrashed(true);
        count++;
      }
    } catch (e) {
      // ข้ามไฟล์ที่ลบไม่ได้
    }
  }
  return count;
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
