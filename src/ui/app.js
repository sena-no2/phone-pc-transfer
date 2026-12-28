/* 互传真实前端。仅使用服务端真实状态与用户提供的 File/文字；无演示记录、无模拟进度。 */
(function () {
  'use strict';
  var SIDE = document.body.dataset.side;
  var IS_PC = SIDE === 'pc';
  // iOS / iPadOS：下载若直接导航到附件，会被系统接管为全屏文件预览，原页面可能失去返回入口。
  // 普通 Safari 页面保留当前页，用同源 Blob 下载真实原文件到“文件”；独立主屏幕快捷页只说明方法，不取文件、不伪装保存。
  var IS_IOS = /iPad|iPhone|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // 主屏幕图标启动时是独立的 WebClip，没有 Safari 的地址栏/返回按钮；它的缓存和页面生命周期也与 Safari 标签页分开。
  // 在这种环境里尤其不能把顶层窗口交给附件或 Blob 预览，否则系统全屏预览会盖住整块 WebClip。
  var IS_IOS_STANDALONE = IS_IOS && (navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
  var API = document.body.dataset.base;
  // 手机与电脑共用的内置英文词典：UI 中文原文为键；手机按语言自动进入、电脑默认中文并可显式切换。用户文件名与消息正文永不翻译。
  var EN = {
    "拍照发电脑": "Take a photo",
    "拍完自动发送到电脑接收文件夹": "Sends to your PC inbox automatically",
    "拍照并自动发送到电脑接收文件夹": "Take a photo and send it to your PC inbox automatically",
    "拍视频发电脑": "Record a video",
    "录完自动发送到电脑接收文件夹": "Sends to your PC inbox automatically",
    "拍视频并自动发送到电脑接收文件夹": "Record a video and send it to your PC inbox automatically",
    "手机相机拍照": "Take a photo with your phone camera",
    "手机相机录制视频": "Record a video with your phone camera",
    "图片": "Image",
    "视频": "Video",
    "音频": "Audio",
    "文字": "Text",
    "文档": "Document",
    "压缩包": "Archive",
    "文件": "File",
    "大小未知": "Unknown size",
    "时间未知": "Unknown time",
    "刚刚": "Now",
    "今天": "Today",
    "昨天": "Yesterday",
    "红豆传输": "Hongdou Transfer",
    "本机日期": "Local date",
    "本机时间": "Local time",
    "已连接": "Connected",
    "重连中": "Reconnecting",
    "未连接": "Offline",
    "网络未知": "Unknown network",
    "本机回环": "Same device",
    "局域网": "Local network",
    "检测中": "Checking",
    "连接中": "Connecting",
    "移动设备": "Mobile device",
    "手机浏览器": "Mobile browser",
    "设备信息暂不可用": "Device info unavailable",
    "互传服务未连接": "Transfer service offline",
    "电脑": "Computer",
    "本机名未知": "Unknown host",
    "无账号体系 · 本机直连": "No account · Direct connection",
    "来自当前浏览器的设备标识": "Device identified by this browser",
    "来自手机": "From phone",
    "发给手机": "To phone",
    "来自电脑": "From PC",
    "发给电脑": "To PC",
    "待机中": "Standby",
    "暂无传输任务": "No active transfers",
    "待机中，暂无传输任务": "Standby, no active transfers",
    "发送完成": "Sent",
    "接收完成": "Received",
    "发送失败": "Send failed",
    "接收失败": "Receive failed",
    "正在发送": "Sending",
    "正在接收": "Receiving",
    "正在确认": "Confirming",
    "未完成 · 可重试": "Incomplete · Retry",
    "暂无记录": "No records yet",
    "暂无预览": "Nothing to preview",
    "等待真实传输记录": "Waiting for transfer history",
    "图片文件已不存在": "Image file is no longer available",
    "此图片格式暂不内嵌预览": "This image format cannot be previewed here",
    "图片暂不可预览": "Image preview is unavailable",
    "文件预览": "File preview",
    "重新加载": "Reload",
    "最近传输预览": "Recent transfer",
    "暂无传输记录": "No transfers yet",
    "正在读取…": "Loading…",
    "最近传输预览：暂无记录": "Recent transfer: none yet",
    "新": "New",
    "发": "Out",
    "当前筛选下没有图片记录": "No image transfers match this filter",
    "切回“全部记录”可以查看其他类型的真实记录。": "Switch back to All to see other transfer types.",
    "电脑没有待接收内容": "Nothing waiting from your PC",
    "电脑发来内容后，会先出现在这里，再下载到本机。": "Items sent from your PC appear here first, ready to download.",
    "还没有发送记录": "Nothing sent yet",
    "从上方发送坞发给电脑的文字、照片和文件会记录在这里。": "Messages, photos and files you send to your PC will appear here.",
    "接收列表是空的": "Nothing received yet",
    "手机发来的文字、照片和文件会出现在这里。": "Messages, photos and files from your phone will appear here.",
    "无法读取真实记录": "Unable to load transfers",
    "正在读取真实记录…": "Loading your transfers…",
    "读取中": "Loading",
    "历史记录文件不可读取": "Transfer history is unreadable",
    "原文件已保留，本端不会覆盖或清空它。请先备份并修复记录文件，然后刷新。": "The original file has been preserved and will not be overwritten. Back it up, repair it, then refresh.",
    "暂不可用": "Unavailable",
    "有新记录到达；已保留你当前的阅读位置，回到该列表顶部可查看最新内容。": "New transfers arrived. Your reading position was kept; return to the top of that list to see them.",
    "仅显示图片记录；未读状态不变。": "Showing images only. Unread status is unchanged.",
    "显示全部类型的记录。": "Showing all transfer types.",
    "移除待接收文件失败：": "Could not remove the incoming file: ",
    "隐藏记录失败：": "Could not hide the transfer: ",
    "关闭": "Close",
    "下载到本机": "Download",
    "复制预览框内的全部文字": "Copy all text in the preview",
    "复制预览框内的文字": "Copy preview text",
    "已复制": "Copied",
    "复制": "Copy",
    "当前浏览器未允许写入剪贴板": "This browser did not allow clipboard access",
    "已复制预览框内的全部文字。": "Copied all text from the preview.",
    "复制失败，请选中框内文字后按 Ctrl+C 再试。": "Copy failed. Select the text and press Ctrl+C to try again.",
    "复制失败，请长按预览框内文字，选中后点系统“拷贝”。": "Copy failed. Touch and hold the text, select it, then tap Copy.",
    "发送记录": "Sent",
    "接收记录": "Received",
    "未读": "Unread",
    "原文件当前不可用": "Original file is currently unavailable",
    "记录仍真实保留；对应的本机或暂存文件已不存在。可能已被移动、删除或尚未同步。": "The transfer record is still here, but the local or temporary file is missing. It may have been moved, deleted or not synced yet.",
    "可使用下方按钮保存原文件，再用本机相册或图像应用查看。": "Use the button below to save the original, then open it with Photos or another app.",
    "图片无法解码或暂不可用": "The image could not be decoded or is unavailable",
    "可使用下方按钮保存原文件后查看。": "Use the button below to save the original, then view it.",
    "视频预览：": "Video preview: ",
    "浏览器无法播放此视频格式": "This browser cannot play this video format",
    "可使用下方按钮保存原文件后播放。": "Use the button below to save the original, then play it with another app.",
    "音频预览：": "Audio preview: ",
    "浏览器无法播放此音频格式": "This browser cannot play this audio format",
    "正在读取完整内容…": "Loading full text…",
    "（空文本）": "(Empty text)",
    "完整文字读取失败": "Could not load the full text",
    "此类型文件不内嵌预览": "Preview is not available for this file type",
    "请先下载到本机，再用相应应用打开。": "Download it to this device, then open it with a suitable app.",
    "请使用下方按钮在资源管理器中定位它，再用本机应用打开。": "Use the button below to locate it in File Explorer, then open it with a local app.",
    "仅看图片": "Images only",
    "仅看图片（再点一次恢复全部）": "Images only (tap again for all)",
    "全部记录": "All records",
    "显示全部记录": "Show all records",
    "查看记录区域": "View transfer history",
    "刷新状态和记录": "Refresh status and records",
    "刷新状态与记录": "Refresh status and records",
    "添加附件": "Add attachment",
    "添加任意类型附件": "Add any attachment",
    "发送到电脑": "Send to PC",
    "发送到电脑（Ctrl+Enter）": "Send to PC (Ctrl+Enter)",
    "写点什么，发给电脑…": "Write a message to your PC…",
    "消息文字，可多行输入": "Message text, multiple lines",
    "待发送文件": "Files to send",
    "读取设备信息…": "Detecting device…",
    "互传": "Transfer",
    "关闭对话框": "Close dialog",
    "关闭（Esc）": "Close (Esc)",
    "设备信息": "Device info",
    "来自电脑的待接收内容": "Items from your PC waiting to be received",
    "发给电脑的真实记录": "Items you sent to your PC",
    "广告": "Ad",
    "广告内容": "Ad content",
    "广告位预览": "Ad preview",
    "互传 · 本地演示素材": "Transfer · Local demo creative",
    "示": "D",
    "请先输入文字或添加至少一个附件。": "Enter a message or attach at least one file first.",
    "正在发送，请稍候": "Sending, please wait",
    "操作失败": "Something went wrong",
    "无法连接互传服务，请检查网络或服务是否在运行": "Cannot reach the transfer service. Check your network or whether the service is running.",
    "服务返回了无法识别的内容": "The service returned an unrecognized response.",
    "移除待接收文件": "Remove incoming file",
    "仅从本端隐藏记录": "Hide from this device only",
    "在资源管理器中显示": "Show in File Explorer",
    "打开本机文件所在位置并选中它": "Open this file's location on this PC and select it",
    "草稿存储失败": "Draft storage failed",
    "草稿存储被中止": "Draft storage was aborted",
    "浏览器草稿存储空间不足：当前草稿仍在页面中；刷新后较大的附件可能无法恢复，请尽快发送或先保留原文件。": "Your browser is low on draft storage. This draft is still on the page; larger attachments may not be restored after refresh. Send soon or keep the original files.",
    "浏览器本地草稿存储暂不可用：当前草稿仍在页面中，但刷新后可能丢失。": "Browser draft storage is unavailable. This draft is still on the page but may be lost after refresh.",
    "移除此附件": "Remove this attachment",
    "正在发送…": "Sending…",
    "未知错误": "Unknown error",
    "本次文字与附件总大小超过 2 GB 上限，请减少内容后再发送。": "The message and attachments exceed the 2 GB total limit. Remove some content and try again.",
    "服务未返回已确认的记录": "The service did not return any confirmed records.",
    "服务返回的发送计划无效，草稿已保留": "The send plan returned by the service was invalid. Your draft has been kept.",
    "待发送清单与暂存任务不一致，请刷新后重新发送，草稿已保留": "The send queue does not match the temporary upload tasks. Refresh and send again; your draft has been kept.",
    "服务未确认提交，草稿已保留，可安全重试": "The service did not confirm submission. Your draft has been kept and it is safe to retry.",
    "正在读取真实状态…": "Refreshing status…",
    "服务返回的状态格式无效": "The service returned status in an invalid format.",
    "暂不支持拖入文字片段，请把文字粘贴到输入框；文件可直接拖入。": "Dropping text snippets isn't supported. Paste the text into the message field; files can be dropped directly.",
    "没有读取到可发送的文件，请重新选择文件。": "No sendable files were found. Please choose the files again.",
    "正在发送，暂时不能更改附件；当前传输结束后再添加。": "Sending is in progress. Attachments can't be changed until this transfer finishes; add them afterward.",
    "文字内容超过 1 MB 上限": "Message exceeds the 1 MB limit.",
    "附件文件名无效": "Invalid attachment filename.",
    "附件大小无效": "Invalid attachment size.",
    "单个附件不能超过 2 GB": "Each attachment cannot exceed 2 GB.",
    "本次发送总量不能超过 2 GB": "Total send size cannot exceed 2 GB.",
    "请先输入内容或添加附件": "Enter a message or add an attachment first.",
    "正在提交，请稍候": "Submission is in progress. Please wait.",
    "仍有附件未上传完成": "Some attachments have not finished uploading.",
    "暂存文件校验失败": "Temporary file verification failed.",
    "目标文件已存在": "A file with this name already exists.",
    "文件不存在或已被移除": "The file does not exist or was removed.",
    "文件不存在": "The file does not exist.",
    "记录不存在或已从本端隐藏": "The transfer does not exist or was hidden on this device.",
    "记录不存在": "The transfer no longer exists.",
    "上传不完整，请重试": "Upload is incomplete. Please try again.",
    "上传已中断，可重试此附件": "Upload was interrupted. You can retry this attachment.",
    "上传连接异常，可重试": "The upload connection failed. Please try again.",
    "写入暂存文件失败": "Could not write the temporary file.",
    "保存暂存文件失败": "Could not save the temporary file.",
    "上传大小与声明不一致": "The uploaded size does not match the declared size.",
    "上传超过声明大小": "The upload exceeded the declared size.",
    "仅支持 PUT 上传": "Only PUT uploads are supported.",
    "传输中断或写入失败": "The transfer was interrupted or the write failed.",
    "文件名无效": "Invalid filename.",
    "提交失败": "Submission failed.",
    "请求格式无效": "Invalid request format.",
    "无法创建传输暂存区": "Could not create temporary upload storage.",
    "传输任务不存在": "The transfer task does not exist.",
    "待上传项不存在": "The upload item does not exist.",
    "传输已提交": "The transfer was already submitted.",
    "传输正在提交": "The transfer is being submitted.",
    "已提交的传输不能取消": "A submitted transfer cannot be canceled.",
    "上传已中止": "Upload canceled.",
    "记录保存失败": "Could not save the transfer.",
    "删除失败": "Delete failed.",
    "服务器内部错误": "Internal server error.",
    "接收列表": "Inbox",
    "跨网私连": "Tailscale",
    "请求失败（HTTP ": "Request failed (HTTP ",
    "Tailscale 私有网络 · 回到同一局域网后空闲时自动切换": "Tailscale private network · switches back automatically when the LAN is reachable and idle",
    "，未完成，可重试": ", incomplete, try again",
    "当前预览：": "Current preview: ",
    "已打开内容，但已读状态未能保存：": "Opened the content, but read status could not be saved: ",
    "移除待接收文件：": "Remove incoming file: ",
    "从本端记录隐藏：": "Hide from this device: ",
    "。草稿仍在本机保留。": ". Your draft is still kept on this device.",
    "下载原文件：": "Download original file: ",
    "下载失败（HTTP ": "Download failed (HTTP ",
    "已交给系统分享面板处理。": "Handed to the system share sheet.",
    "已取消保存，当前页面保持不变。": "Save canceled. You are still on this page.",
    "主屏幕图标内不能直接接管下载：请长按上方的图片，选择“存储到照片”；也可以关闭图标应用后从 Safari 打开红豆传输再下载。": "Home-screen apps cannot take over downloads. Touch and hold the image above and choose Save to Photos, or open Hongdou Transfer in Safari to download.",
    "主屏幕图标内暂时无法直接保存这个文件。请先点“关闭”留在应用内，或关闭图标应用后从 Safari 打开红豆传输再下载。": "This home-screen app cannot save this file directly. Close this dialog to stay in the app, or reopen Hongdou Transfer in Safari to download.",
    "已交给系统保存；如出现文件预览，关闭预览即可回到红豆传输。": "Save handed to iOS. If a preview opens, dismiss it to return to Hongdou Transfer.",
    "无法保存到本机：": "Could not save: ",
    "。可稍后重新打开此记录。": ". You can reopen this record later.",
    "移除附件 ": "Remove attachment ",
    "视频已录好，正在发送到电脑接收文件夹…": "Video recorded. Sending it to your PC inbox…",
    "照片已拍好，正在发送到电脑接收文件夹…": "Photo captured. Sending it to your PC inbox…",
    "视频已录好并加入待发送队列。当前已有未发送草稿，请确认后点红色发送钮一起发送。": "Video recorded and added to the queue. You already have an unsent draft: review it, then press the red send button to send them together.",
    "照片已拍好并加入待发送队列。当前已有未发送草稿，请确认后点红色发送钮一起发送。": "Photo captured and added to the queue. You already have an unsent draft: review it, then press the red send button to send them together.",
    "附件“": "Attachment \"",
    "浏览器无法读取附件“": "This browser could not read \"",
    "草稿与待发送附件已保留，可直接重试。": "Your draft and pending attachments are still here. You can retry now.",
    "请检查草稿后重试。": "Please check your draft and try again.",
    "刷新失败：": "Refresh failed: ",
    "。已显示的记录与当前草稿、待发送附件均未丢失。": ". Existing records, your draft and pending attachments are still here.",
    "Windows 电脑": "Windows PC",
    "Linux 电脑": "Linux PC",
    "从上方发送坞发给手机的每一项都会记录在这里。": "Every item you send to your phone from the composer above appears here.",
    "已从电脑端接收列表隐藏“": "Hid \"",
    "”；接收到的文件仍保留在本机接收文件夹。": "\" from the PC inbox. The received file is still kept in the local receive folder.",
    "已从电脑端发送记录隐藏“": "Hid \"",
    "”；不会撤回或删除手机端内容。": "\" from the PC sent history. Nothing on the phone is recalled or deleted.",
    "已在资源管理器中打开你指定的定位文件夹。": "Opened your custom locate folder in File Explorer.",
    "已在本机资源管理器中定位并选中文件。": "Located and selected the file in File Explorer on this PC.",
    "已调用打开自定义定位文件夹动作；当前为测试模式，未实际启动资源管理器窗口。": "The custom locate folder action was invoked; this is test mode, so no File Explorer window was opened.",
    "已调用本机打开动作；当前为测试模式，未实际启动资源管理器窗口。": "The local open action was invoked; this is test mode, so no File Explorer window was opened.",
    "无法打开资源管理器：": "Could not open File Explorer: ",
    "已在资源管理器中打开本机接收文件夹。": "Opened the local receive folder in File Explorer.",
    "已调用打开接收文件夹动作；当前为测试模式，未实际启动资源管理器窗口。": "The open receive folder action was invoked; this is test mode, so no File Explorer window was opened.",
    "无法打开文件夹：": "Could not open the folder: ",
    "本机操作": "This PC",
    "查看本机保存信息": "Connection & storage info",
    "自定义定位文件夹": "Custom locate folder",
    "打开本机接收文件夹": "Open receive folder",
    "默认打开接收文件夹并定位记录文件；设置自定义定位后，「打开本机接收文件夹」和记录的「在资源管理器中显示」都会打开你指定的文件夹。": "By default, opens the receive folder and selects the transfer file. With a custom locate folder, both Open receive folder and a record's Show in File Explorer open the folder you choose.",
    "读取连接状态…": "Reading connection status…",
    "连接与当前传输": "Connection and current transfer",
    "打开操作菜单": "Open actions menu",
    "操作菜单": "Actions menu",
    "上一张": "Previous",
    "下一张": "Next",
    "本机操作菜单": "PC actions menu",
    "发送到手机": "Send to phone",
    "回复手机，或把电脑文件拖到这里…": "Reply to your phone, or drop PC files here…",
    "消息文字，可多行输入，也可把文件拖到页面上": "Message text, multiple lines; you can also drop files onto the page",
    "发送到手机（Ctrl+Enter）": "Send to phone (Ctrl+Enter)",
    "接收到的文件与文字记录": "Received files and messages",
    "发送到手机的真实记录": "Transfers sent to your phone",
    "设备与账号": "Device and account",
    "界面语言：English": "Interface language: Chinese",
    "未知": "Unknown",
    "应用版本": "App version",
    "运行角色": "Running as",
    "本机名称": "PC name",
    "操作系统": "Operating system",
    "当前网络类型": "Current network",
    "接收文件夹": "Receive folder",
    "文件夹状态": "Folder status",
    "资源管理器定位": "File Explorer locate",
    "历史记录文件": "History file",
    "尚未连接": "Not connected yet",
    "尚未读取": "Not read yet",
    "可访问": "Accessible",
    "当前不存在": "Currently missing",
    "可读写": "Readable and writable",
    "原文件不可读，已保护未覆盖": "Unreadable original protected from overwrite",
    "电脑端 · 真实运行状态": "PC · Live status",
    "以下信息来自当前互传服务与浏览器，不包含访问令牌。": "The details below come from the running transfer service and this browser. Access tokens are not included.",
    "电脑端 · 本机管理页": "PC · Local admin page",
    "默认 · 跟随每条记录的实际位置": "Default · Follow each record's actual location",
    "自定义 · ": "Custom · ",
    "（当前不可访问）": " (currently inaccessible)",
    "令牌只用于当前私有页面地址，不在此面板显示，也不会写入服务日志。接收文件夹和记录保存在这台电脑的互传运行目录或其配置位置；从这里修改会真实影响本机数据。": "Tokens are only part of the private page address. They are never shown here or written to service logs. The receive folder and history are stored in this PC's transfer data directory or configured location; changes made here affect real local data.",
    "接收文件夹当前不存在": "The receive folder currently does not exist",
    "电脑端 · 资源管理器定位": "PC · File Explorer locate",
    "指定一个准确的文件夹后，「打开本机接收文件夹」和记录的「在资源管理器中显示」都会直接打开它。留空保存或恢复默认，则继续跟随每条记录的实际位置。": "Choose one folder and both Open receive folder and a record's Show in File Explorer will open it directly. Save an empty value or restore the default to follow each record's actual location again.",
    "当前使用自定义定位文件夹": "Using a custom locate folder",
    "当前自定义定位文件夹不可访问": "The custom locate folder is inaccessible",
    "当前使用默认定位": "Using the default locate behavior",
    "菜单打开接收文件夹；记录按钮定位并尽量选中对应文件。": "The menu opens the receive folder; each record button locates the file and selects it when possible.",
    "定位文件夹路径": "Locate folder path",
    "输入或粘贴完整文件夹路径，例如 D:\\手机接收": "Enter or paste a full folder path, for example D:\\Phone Inbox",
    "填入当前接收文件夹": "Use current receive folder",
    "已填入当前接收文件夹，点击「保存设置」后生效。": "Filled in the current receive folder. Choose Save settings to apply it.",
    "请输入这台电脑上的完整文件夹路径（带盘符或网络共享路径均可）。可直接粘贴资源管理器「复制为路径」带引号的内容。保存时会检查文件夹是否存在，不会移动或改动里面的文件。": "Enter a full folder path on this PC (a drive letter or network share is fine). You can paste the quoted output of Copy as path in File Explorer. Saving checks that the folder exists; it does not move or change any files inside it.",
    "恢复默认": "Restore default",
    "恢复为跟随每条记录的实际位置": "Restore following each record's actual location",
    "当前已是默认定位": "Already using the default locate behavior",
    "保存设置": "Save settings",
    "正在检查并保存…": "Checking and saving…",
    "已保存：资源管理器定位将打开你指定的文件夹。": "Saved. File Explorer locate will open your chosen folder.",
    "已恢复默认定位：将按记录的实际位置打开。": "Default locate restored. Records will open at their actual locations.",
    "定位文件夹未保存：": "The locate folder was not saved: ",
    "文件夹路径格式无效": "Invalid folder path format.",
    "文件夹路径过长或包含无效字符": "The folder path is too long or contains invalid characters.",
    "原电脑端设置文件不可读，未覆盖它；请先检查或移走原文件": "The existing PC settings file is unreadable and was not overwritten. Check it or move the original file first.",
    "仅电脑本机可查看保存目录": "Saved locations can only be viewed on this PC.",
    "仅电脑本机可修改定位文件夹": "The locate folder can only be changed on this PC.",
    "缺少定位文件夹设置": "The locate folder setting is missing.",
    "指定的文件夹不存在或无法访问，请检查路径后重试": "The specified folder does not exist or cannot be accessed. Check the path and try again.",
    "指定路径不是文件夹，请输入文件夹的完整路径": "The specified path is not a folder. Enter the full path to a folder.",
    "无法保存定位设置，请检查运行目录的写入权限": "Could not save locate settings. Check write permission for the runtime directory.",
    "仅电脑本机可打开文件夹": "Folders can only be opened on this PC.",
    "自定义定位文件夹当前不存在或无法访问，请到「自定义定位文件夹」重新指定": "The custom locate folder does not exist or cannot be accessed. Choose another one in Custom locate folder.",
    "无法打开资源管理器": "Could not open File Explorer.",
    "仅电脑本机可打开原文件": "Original files can only be opened on this PC.",
    "无法在资源管理器中打开指定文件夹": "Could not open the specified folder in File Explorer.",
    "本机文件已不存在": "The local file no longer exists.",
    "无法在资源管理器中显示": "Could not show the file in File Explorer.",
    "请求内容过大": "The request is too large.",
    "请求读取失败": "Could not read the request.",
    "请求中断": "The request was interrupted.",
    "JSON 格式无效": "Invalid JSON format.",
    "接口不存在": "The API endpoint does not exist."
  };
  var LANG = (function () {
    var q = ''; try { q = String(new URLSearchParams(location.search).get('lang') || '').toLowerCase(); } catch (e) {}
    if (/^zh(?:[-_]|$)/.test(q)) return 'zh';
    if (/^en(?:[-_]|$)/.test(q)) return 'en';
    // The PC workbench stays Chinese by default so existing desktop users see no
    // change; ?lang=en (or its menu language item) enables the real English UI.
    if (IS_PC) return 'zh';
    var nav = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    return /^zh(?:[-_]|$)/i.test(nav) ? 'zh' : 'en';
  })();
  function L(zh, en) { if (LANG !== 'en') return zh; if (typeof en === 'string') return en; return Object.prototype.hasOwnProperty.call(EN, zh) ? EN[zh] : zh; }
  function networkDisplay(network) { var nt = network && network.type; if (nt === 'tailscale') return L('跨网私连', 'Tailscale'); if (nt === 'loopback') return L('本机回环', 'Same device'); if (nt === 'lan') return L('局域网', 'Local network'); return L((network && network.label) || '网络未知', 'Unknown network'); }
  function localizeServerMessage(raw) {
    if (LANG !== 'en' || typeof raw !== 'string') return raw;
    if (Object.prototype.hasOwnProperty.call(EN, raw)) return EN[raw];
    var m = /^一次最多发送 (\d+) 个附件$/.exec(raw); if (m) return 'You can send up to ' + m[1] + ' attachments at a time.';
    if (/^请输入完整路径，例如 /.test(raw)) return 'Enter a full path, such as D:\\Phone Inbox, or a network share folder.';
    return raw;
  }
  function localizeDocument() {
    // 电脑端英文的实际排版适配：只在英文界面注入，中文原稿完全不受影响。
    if (IS_PC && LANG === 'en') {
      var enFit = document.createElement('style'); enFit.id = 'pc-en-fit';
      enFit.textContent = [
        'html[lang="en"] .brandline{gap:6px;font-size:12px;letter-spacing:1px}',
        'html[lang="en"] .brandline .sep{display:none}',
        'html[lang="en"] .brandline .conn{font-size:11.5px;letter-spacing:.8px}',
        'html[lang="en"] .brandline .net-pill{height:24px;padding:0 9px;font-size:10.5px;letter-spacing:.35px}',
        'html[lang="en"] .file{gap:9px;padding-right:8px}',
        'html[lang="en"] .file .newtag{font-size:11px;letter-spacing:.3px;padding:4px 7px 5px;margin-left:0}',
        'html[lang="en"] .file .x{width:32px}',
        'html[lang="en"] .fname{font-size:18.5px;letter-spacing:.35px}',
        'html[lang="en"] .fsub,html[lang="en"] .rsub{font-size:12.5px;letter-spacing:.25px}',
        'html[lang="en"] .cap-sub{font-size:13px;letter-spacing:.35px}'
      ].join('\n');
      document.head.appendChild(enFit);
    }
    if (LANG !== 'en') return;
    document.documentElement.lang = 'en'; document.title = 'Hongdou Transfer';
    // 手机的原生文件输入与 toast 位于 .screen 之外；本地化整个文档，连同隐藏控件的无障碍标签一起处理（此时尚未渲染任何用户数据）。
    var roots = [IS_PC ? document.getElementById('desk') : document.body, document.getElementById('modalBackdrop')], attrs = ['aria-label', 'title', 'placeholder', 'aria-valuetext'];
    roots.forEach(function (root) {
      if (!root) return;
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), node;
      while ((node = walker.nextNode())) { var raw = node.nodeValue.trim(); if (raw && Object.prototype.hasOwnProperty.call(EN, raw)) node.nodeValue = node.nodeValue.replace(raw, EN[raw]); }
      Array.prototype.forEach.call(root.querySelectorAll('*'), function (e) { attrs.forEach(function (a) { var v = e.getAttribute(a); if (v && Object.prototype.hasOwnProperty.call(EN, v)) e.setAttribute(a, EN[v]); }); });
    });
  }
  var MAX_FILE = 2 * 1024 * 1024 * 1024;
  var MAX_TOTAL = 2 * 1024 * 1024 * 1024;
  var MAX_FILES = 20;
  var MAX_INPUT = IS_PC ? 160 : 132;
  var $ = function (id) { return document.getElementById(id); };
  var el = {};
  ['connText','netNow','dateNow','timeNow','refreshBtn','menuBtn','deskMenu','menuRefresh','menuLocator','menuOpenFolder','menuInfo','langBtn','recentBtn','recentLabel','recentName','recentBadge','filterImagesBtn','filterAllBtn','dial','dialLabel','pct','dialSub','ringInk','coverArt','coverImg','coverFallback','captionTitle','captionSub','prevBtn','nextBtn','dock','queue','msg','filePicker','cameraBtn','cameraPicker','videoBtn','videoPicker','sendBtn','inboxList','inboxCount','sentList','sentCount','inboxSection','sentSection','deviceModel','deviceName','modalBackdrop','modalTitle','modalMeta','modalBody','modalFoot','modalClose','toast'].forEach(function (id) { el[id] = $(id); });

  var data = null;
  var loadError = null;
  var filter = 'all';
  var selectedId = null;
  var pending = [];
  var entrySeq = 0;
  var attempt = null;
  var sending = false;
  var deleting = new Set();
  var refreshInFlight = false;
  var refreshAgain = false;
  var manualQueued = false;
  var refreshTimer = 0;
  var toastTimer = 0;
  var sse = null;
  var sseOpen = false;
  var everConnected = false;
  var live = new Map();
  var expiryTimers = new Map();
  var localUpload = null;
  var menuOpen = false;
  var modalOpen = false;
  var modalMode = '';
  var modalRecordId = null;
  var lastFocused = null;
  var dragDepth = 0;
  var draftWarned = false;
  var draftWrite = Promise.resolve();
  var draftGeneration = 0;
  var draftTimer = 0;
  var dbPromise = null;
  var failedCovers = new Set();
  var pinSentOnNextRender = false;
  var lanSwitchTimer = 0;
  var lanSwitchBusy = false;
  var lanSwitchDone = false;
  var LAN_SWITCH_RETRY_MS = 15000;
  var TEXT_KEY = 'huchuan.draft.' + SIDE + '.text';
  var ATTEMPT_KEY = 'huchuan.draft.' + SIDE + '.attempt';
  var CLEAR_KEY = 'huchuan.draft.' + SIDE + '.clearedAt';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Static icon vocabulary (trusted literals only) ----------
  var ICONS = {
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="4"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4 3 3 3-2 5 4"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="14" height="14" rx="4"/><path d="M17 10l4-2v8l-4-2z"/></svg>',
    audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-4M8 18V6M12 15V9M16 19V5M20 14v-4"/></svg>',
    text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 16h6"/></svg>',
    // 电脑端文字记录预览卡：方案 1「柔圆便笺」炭灰图标（浅色软陶底专用，小尺寸附件继续使用 text）。
    textCover: '<svg viewBox="0 0 96 96" fill="none" stroke="currentColor" stroke-width="3.7" stroke-linecap="round" stroke-linejoin="round"><path d="M30 14h24l23 23v40a7 7 0 0 1-7 7H26a7 7 0 0 1-7-7V21a7 7 0 0 1 7-7Z"/><path d="M54 14v16a7 7 0 0 0 7 7h16"/><path d="M32 52h26M32 64h18"/></svg>',
    document: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 3v2h4V3M10 8h4M10 11h4M10 14h4M11 17h2"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h5"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13l2.5-8h11L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h5l1 3h4l1-3h5"/></svg>',
    sent: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3L3 10l7 3 3 7z"/><path d="M10 13l5-5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.2"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M10 5H5v14h14v-5"/></svg>'
  };
  var LABELS = { image: '图片', video: '视频', audio: '音频', text: '文字', document: '文档', archive: '压缩包', file: '文件' };
  function kindLabel(kind) { return L(LABELS[kind] || LABELS.file); }
  function iconNode(kind) { var s = document.createElement('span'); s.innerHTML = ICONS[kind] || ICONS.file; return s.firstChild; }

  // ---------- Shared formatting ----------
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function formatBytes(n) {
    var v = Number(n);
    if (!isFinite(v) || v < 0) return L('大小未知');
    if (v < 1024) return Math.round(v) + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'];
    var i = -1;
    do { v /= 1024; i++; } while (v >= 1024 && i < units.length - 1);
    var digits = v >= 100 ? 0 : (v >= 10 ? 1 : 2);
    var out = v.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
    return out + ' ' + units[i];
  }
  function formatTime(ms) {
    if (!Number.isFinite(Number(ms)) || Number(ms) <= 0) return L('时间未知');
    var d = new Date(Number(ms)); var now = new Date();
    if (isNaN(d.getTime())) return L('时间未知');
    var diff = now.getTime() - d.getTime();
    var startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var startRec = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var dayDiff = Math.round((startToday - startRec) / 86400000);
    var hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (diff >= 0 && diff < 60000) return L('刚刚');
    if (dayDiff === 0) return L('今天') + ' ' + hm;
    if (dayDiff === 1) return L('昨天') + ' ' + hm;
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '/' + pad2(d.getDate()) + ' ' + hm;
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + pad2(d.getDate()) + ' ' + hm;
  }
  function formatAbsolute(ms) {
    if (!Number.isFinite(Number(ms)) || !ms) return L('时间未知');
    var d = new Date(Number(ms)); if (isNaN(d.getTime())) return L('时间未知');
    return d.getFullYear() + '/' + pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function sourceLabel(rec) {
    var incoming = rec.from !== SIDE;
    if (SIDE === 'pc') return incoming ? L('来自手机') : L('发给手机');
    return incoming ? L('来自电脑') : L('发给电脑');
  }
  function shorten(name, max) {
    var chars = Array.from(String(name || L('文件')));
    return chars.length > max ? chars.slice(0, max).join('') + '…' : chars.join('');
  }
  function escapeLabel(v) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); }
  function mediaUrl(rec, download) { return API + '/api/records/' + encodeURIComponent(rec.id) + '/media' + (download ? '?download=1' : ''); }
  function isInlineImage(rec) { return rec && rec.type === 'image' && rec.available && /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(rec.storedName || rec.name || ''); }

  // ---------- Safe, honest notifications ----------
  function toast(message, type, duration) {
    if (!el.toast) return;
    clearTimeout(toastTimer);
    var tone = type || 'success';
    el.toast.textContent = message;
    el.toast.className = 'toast show' + (tone === 'error' ? ' error' : tone === 'warn' ? ' warn' : ' success');
    el.toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    el.toast.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite');
    toastTimer = setTimeout(function () { el.toast.className = 'toast ' + tone; }, duration || (tone === 'error' ? 4800 : tone === 'warn' ? 3800 : 2400));
  }
  function friendly(e) {
    if (!e) return L('操作失败');
    if (e.network) return L('无法连接互传服务，请检查网络或服务是否在运行');
    return e.message || L('操作失败');
  }
  function makeError(message, extra) { var e = new Error(message); if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; }); return e; }
  async function apiJson(method, suffix, body) {
    var options = { method: method, cache: 'no-store', headers: {} };
    if (body !== undefined) { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(body); }
    var res;
    try { res = await fetch(API + suffix, options); } catch (e) { throw makeError(L('无法连接互传服务，请检查网络或服务是否在运行'), { network: true }); }
    var payload = null;
    try { payload = await res.json(); } catch (e) {}
    if (!res.ok) throw makeError(payload && payload.error ? localizeServerMessage(payload.error) : L('请求失败（HTTP ' + res.status + '）', 'Request failed (HTTP ' + res.status + ')'), { status: res.status });
    if (!payload || typeof payload !== 'object') throw makeError(L('服务返回了无法识别的内容'));
    return payload;
  }

  // ---------- Clock, connection, footer ----------
  function renderClock() {
    var now = new Date();
    el.dateNow.textContent = (now.getMonth() + 1) + '/' + pad2(now.getDate());
    var h = now.getHours(); var period = h >= 12 ? 'PM' : 'AM'; var h12 = h % 12 || 12;
    el.timeNow.textContent = h12 + ':' + pad2(now.getMinutes()) + ' ' + period;
    el.dateNow.dateTime = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
    el.timeNow.dateTime = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    el.dateNow.title = L('本机日期'); el.timeNow.title = L('本机时间');
  }
  function renderConnection() {
    el.connText.textContent = sseOpen ? L('已连接') : (everConnected || navigator.onLine !== false ? L('重连中') : L('未连接'));
    el.connText.classList.toggle('on', sseOpen);
    el.connText.classList.toggle('off', !sseOpen);
    el.netNow.hidden = !sseOpen;
    if (data && data.network) { el.netNow.textContent = networkDisplay(data.network); el.netNow.title = data.network.type === 'tailscale' ? L('Tailscale 私有网络 · 回到同一局域网后空闲时自动切换', 'Tailscale private network · switches back automatically when the LAN is reachable and idle') : networkDisplay(data.network); }
    else if (!sseOpen) el.netNow.textContent = L('检测中');
  }
  // ---------- Automatic return from Tailscale to LAN ----------
  // The server advertises private LAN origins only for phone requests arriving on its
  // Tailscale address. Switching reloads onto another origin, so never do it while a
  // message, attachment, upload, or preview is active: drafts remain exactly where they are.
  function lanProbeUrls(origin) {
    try {
      var u = new URL(origin);
      if (u.protocol !== location.protocol || u.port !== location.port || u.hostname === location.hostname) return null;
      if (u.username || u.password) return null;
      var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(u.hostname);
      if (!m) return null;
      var a = m.slice(1).map(Number);
      if (a.some(function (n) { return n < 0 || n > 255; })) return null;
      var isPrivate = a[0] === 10 || (a[0] === 172 && a[1] >= 16 && a[1] <= 31) || (a[0] === 192 && a[1] === 168);
      if (!isPrivate) return null;
      u.pathname = location.pathname.replace(/\/+$/, '') + '/assets/lan-probe.gif';
      u.search = '?lan-probe=' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      u.hash = '';
      var probeUrl = u.href;
      u.pathname = location.pathname; u.search = location.search; u.hash = location.hash;
      return { probeUrl: probeUrl, targetUrl: u.href };
    } catch (e) { return null; }
  }
  function probeLanOrigin(origin) {
    return new Promise(function (resolve) {
      var urls = lanProbeUrls(origin); if (!urls) return resolve('');
      var image = new Image(); var settled = false;
      var timer = setTimeout(function () { finish(false); }, 1500);
      function finish(ok) { if (settled) return; settled = true; clearTimeout(timer); image.onload = image.onerror = null; if (!ok) { try { image.src = ''; } catch (e) {} } resolve(ok ? urls.targetUrl : ''); }
      image.referrerPolicy = 'no-referrer';
      image.onload = function () { finish(true); }; image.onerror = function () { finish(false); };
      image.src = urls.probeUrl;
    });
  }
  function safeToLeaveOrigin() { return !sending && pending.length === 0 && !String(el.msg.value || '').trim() && !modalOpen; }
  function armLanSwitch(delay, reset) {
    if (IS_PC || lanSwitchDone) return;
    if (reset && lanSwitchTimer) { clearTimeout(lanSwitchTimer); lanSwitchTimer = 0; }
    if (lanSwitchTimer || lanSwitchBusy) return;
    if (!data || !data.network || data.network.type !== 'tailscale' || !Array.isArray(data.lanOrigins) || !data.lanOrigins.length) return;
    var wait = typeof delay === 'number' ? delay : LAN_SWITCH_RETRY_MS;
    lanSwitchTimer = setTimeout(function () { lanSwitchTimer = 0; attemptLanSwitch(); }, wait);
  }
  async function attemptLanSwitch() {
    if (IS_PC || lanSwitchBusy || lanSwitchDone || !data || !data.network || data.network.type !== 'tailscale' || !Array.isArray(data.lanOrigins) || !data.lanOrigins.length) return;
    if (document.hidden || navigator.onLine === false || !safeToLeaveOrigin()) { armLanSwitch(); return; }
    lanSwitchBusy = true;
    try {
      for (var i = 0; i < data.lanOrigins.length; i++) {
        var target = await probeLanOrigin(data.lanOrigins[i]);
        if (!target || lanSwitchDone) continue;
        if (!data || !data.network || data.network.type !== 'tailscale' || !safeToLeaveOrigin()) return;
        lanSwitchDone = true;
        location.replace(target);
        return;
      }
    } catch (e) {} finally { lanSwitchBusy = false; if (!lanSwitchDone) armLanSwitch(); }
  }
  function phoneLabel() {
    var ua = navigator.userAgent || '';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Android/i.test(ua)) { var m = /Android\s+([\d.]+)/i.exec(ua); return m ? 'Android ' + m[1] : 'Android'; }
    if (/Mobile/i.test(ua)) return L('移动设备');
    return L('手机浏览器');
  }
  function renderFooter() {
    if (IS_PC) {
      if (!data || !data.server) { if (!data) { el.deviceModel.textContent = L('设备信息暂不可用'); el.deviceName.textContent = L('互传服务未连接'); } return; }
      var label = L(data.server.label || '电脑'); var host = data.server.hostname || L('本机名未知');
      el.deviceModel.textContent = label + ' · ' + host;
      el.deviceName.textContent = L('无账号体系 · 本机直连');
      el.deviceModel.title = (data.server.platform || '') + (data.server.release ? ' ' + data.server.release : '');
    } else {
      el.deviceModel.textContent = phoneLabel();
      // 手机端没有账号体系，也不向用户显示额外连接说明；只保留品牌与可识别的设备型号。
      el.deviceName.textContent = ''; el.deviceName.hidden = true;
      var accountSep = el.deviceName.previousElementSibling; if (accountSep) accountSep.hidden = true;
      el.deviceModel.title = L('来自当前浏览器的设备标识');
    }
  }

  // ---------- Progress dial ----------
  function scheduleExpiry(id, ms) {
    clearTimeout(expiryTimers.get(id));
    expiryTimers.set(id, setTimeout(function () { var cur = live.get(id); if (cur && cur.status !== 'uploading' && cur.status !== 'committing') { live.delete(id); expiryTimers.delete(id); renderDial(); } }, ms));
  }
  function handleTransfer(view) {
    if (!view || typeof view.id !== 'string') return;
    view._at = Date.now();
    if (view.status === 'uploading' || view.status === 'committing') {
      clearTimeout(expiryTimers.get(view.id)); expiryTimers.delete(view.id); live.set(view.id, view);
    } else if (view.status === 'completed') {
      view.percent = 100; view.bytesDone = view.bytesTotal; live.set(view.id, view); scheduleExpiry(view.id, 1400);
    } else if (view.status === 'failed') {
      live.set(view.id, view); scheduleExpiry(view.id, 2300);
    }
    renderDial();
  }
  function pickTransfer() {
    var arr = Array.from(live.values());
    if (!arr.length) return null;
    arr.sort(function (a, b) { var ao = a.from === SIDE ? 1 : 0; var bo = b.from === SIDE ? 1 : 0; if (ao !== bo) return bo - ao; return (b._at || 0) - (a._at || 0); });
    return arr[0];
  }
  function renderDial() {
    var t = localUpload ? null : pickTransfer();
    if (localUpload && live.has(localUpload.id)) t = live.get(localUpload.id);
    if (!t) {
      el.dial.className = 'dial idle'; el.dialLabel.textContent = L('待机中'); el.pct.textContent = '—'; el.dialSub.textContent = L('暂无传输任务');
      el.ringInk.style.strokeDashoffset = '100';
      el.dial.setAttribute('role', 'progressbar'); el.dial.setAttribute('aria-valuemin', '0'); el.dial.setAttribute('aria-valuemax', '100'); el.dial.setAttribute('aria-valuenow', '0'); el.dial.setAttribute('aria-valuetext', L('待机中，暂无传输任务'));
      return;
    }
    var outgoing = t.from === SIDE;
    var computed = Math.max(0, Math.min(100, Math.round(Number(t.percent) || 0)));
    var label, sub, cls = 'dial active', shownPct = String(computed), offset = String(100 - computed), ariaNow = String(computed);
    if (t.status === 'completed') {
      var doneCount = t.fileCount || 1; label = outgoing ? L('发送完成') : L('接收完成'); sub = LANG === 'en' ? doneCount + ' transferred' : doneCount + ' 项已传输'; cls = 'dial active completed'; shownPct = '100'; offset = '0'; ariaNow = '100';
    } else if (t.status === 'failed') {
      // 字节上传完也可能在原子提交/落盘阶段失败，故失败态绝不复用 100% 或完成光效。
      label = outgoing ? L('发送失败') : L('接收失败'); sub = L('未完成 · 可重试'); cls = 'dial active failed'; shownPct = '!'; offset = '100'; ariaNow = '0';
    } else if (t.status === 'committing') {
      label = outgoing ? L('正在发送') : L('正在接收'); sub = L('正在确认') + ' · ' + (t.fileIndex || 1) + '/' + (t.fileCount || 1);
    } else {
      label = outgoing ? L('正在发送') : L('正在接收'); sub = (t.fileIndex || 1) + '/' + (t.fileCount || 1) + ' · ' + shorten(t.fileName, LANG === 'en' ? 10 : 15);
    }
    el.dial.className = cls; el.dialLabel.textContent = label; el.dialSub.textContent = sub;
    // 两端定稿一致：完成态盘心显示绿色勾号；发送中仍为真实百分比，失败仍为感叹号。
    if (t.status === 'completed') {
      el.pct.innerHTML = '<svg class="dial-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.4l4.4 4.4L19 7.6"/></svg>';
    } else { el.pct.textContent = shownPct; }
    el.ringInk.style.strokeDashoffset = offset;
    el.dial.setAttribute('role', 'progressbar'); el.dial.setAttribute('aria-valuemin', '0'); el.dial.setAttribute('aria-valuemax', '100'); el.dial.setAttribute('aria-valuenow', ariaNow);
    el.dial.setAttribute('aria-valuetext', t.status === 'failed' ? label + L('，未完成，可重试', ' — incomplete, try again') : LANG === 'en' ? label + ' ' + computed + '% · ' + sub : label + ' ' + computed + '%，' + sub);
  }

  // ---------- Gallery: real cover previews, captions and previous/next navigation ----------
  function currentRecord() { return data && selectedId ? data.records.find(function (r) { return r.id === selectedId; }) || null : null; }
  function renderGallery() {
    // 手机端定稿已移除侧预览位；共享刷新流程仍可安全调用，不再存在任何隐藏假预览节点。
    if (!el.coverArt) return;
    var records = data && Array.isArray(data.records) ? data.records : [];
    if (selectedId && !records.some(function (r) { return r.id === selectedId; })) selectedId = null;
    if (!selectedId && records.length) selectedId = records[0].id;
    var rec = currentRecord();
    if (IS_PC && el.coverFallback.parentElement) el.coverFallback.parentElement.classList.toggle('cover-text', !!rec && rec.type === 'text');
    el.prevBtn.disabled = !rec || records.length <= 1; el.nextBtn.disabled = !rec || records.length <= 1;
    el.prevBtn.type = 'button'; el.nextBtn.type = 'button';
    if (!rec) {
      el.coverImg.hidden = true; el.coverImg.removeAttribute('src'); el.coverImg.alt = '';
      el.coverFallback.hidden = false; el.coverFallback.className = 'cover-fallback';
      el.coverFallback.innerHTML = ICONS.inbox + '<span>' + L('暂无记录') + '</span>';
      el.captionTitle.textContent = L('暂无预览'); el.captionTitle.title = '';
      el.captionSub.textContent = L('等待真实传输记录'); el.captionSub.title = '';
      return;
    }
    var showImg = isInlineImage(rec) && !failedCovers.has(rec.id);
    if (showImg) {
      el.coverImg.hidden = false;
      var src = mediaUrl(rec);
      if (el.coverImg.getAttribute('src') !== src) el.coverImg.src = src;
      el.coverImg.alt = L('当前预览：', 'Current preview: ') + rec.title;
      el.coverImg.onerror = function () { if (selectedId === rec.id) { failedCovers.add(rec.id); renderGallery(); } };
      el.coverFallback.hidden = true;
    } else {
      el.coverImg.hidden = true; el.coverImg.onerror = null; el.coverImg.removeAttribute('src'); el.coverImg.alt = '';
      el.coverFallback.hidden = false;
      var kind = rec.type || 'file'; var cls = ['image','video','audio','text','document','archive','file'].indexOf(kind) >= 0 ? kind : 'file';
      el.coverFallback.className = 'cover-fallback ' + cls;
      var textLabel = rec.type === 'image' && !rec.available ? L('图片文件已不存在') : (LANG === 'en' ? kindLabel(kind) + ' preview' : kindLabel(kind) + '预览');
      if (rec.type === 'image' && rec.available && !isInlineImage(rec)) textLabel = L('此图片格式暂不内嵌预览');
      if (rec.type === 'image' && failedCovers.has(rec.id)) textLabel = L('图片暂不可预览');
      // 本轮只调整电脑端文字记录：浅色底、炭灰柔圆图标、卡片内改称「文件预览」。
      if (IS_PC && kind === 'text') { textLabel = L('文件预览'); el.coverFallback.innerHTML = ICONS.textCover + '<span>' + textLabel + '</span>'; }
      else el.coverFallback.innerHTML = (ICONS[kind] || ICONS.file) + '<span>' + textLabel + '</span>';
    }
    el.captionTitle.textContent = rec.title; el.captionTitle.title = rec.title;
    var sub = formatBytes(rec.size) + ' · ' + sourceLabel(rec) + ' · ' + formatTime(rec.createdAt);
    el.captionSub.textContent = sub; el.captionSub.title = sub;
  }
  async function markRead(rec) {
    if (!rec || !rec.unread) return;
    try {
      await apiJson('POST', '/api/records/' + encodeURIComponent(rec.id) + '/read', {});
      if (rec && data) { var found = data.records.find(function (r) { return r.id === rec.id; }); if (found) found.unread = false; renderLists(); renderGallery(); renderRecent(); }
      queueRefresh();
    } catch (e) { toast(L('已打开内容，但已读状态未能保存：', 'Opened the content, but read status could not be saved: ') + friendly(e), 'warn', 3600); }
  }
  function selectBy(delta) {
    if (!data || data.records.length <= 1) return;
    var idx = data.records.findIndex(function (r) { return r.id === selectedId; }); if (idx < 0) idx = 0;
    idx = (idx + delta + data.records.length) % data.records.length;
    selectedId = data.records[idx].id; renderGallery(); renderRecent();
    var rec = currentRecord(); if (rec && rec.unread) markRead(rec);
  }
  // ---------- Lists, filters, read and hide/delete ----------
  function filtered(list) { return filter === 'images' ? list.filter(function (r) { return r.type === 'image'; }) : list; }
  function stateNode(kind, title, sub, withRetry) {
    var box = document.createElement('div'); box.className = 'list-state ' + kind; box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    if (kind === 'loading') { var sp = document.createElement('span'); sp.className = 'spinner'; sp.setAttribute('aria-hidden', 'true'); box.appendChild(sp); }
    else { var ico = document.createElement('span'); ico.className = 'state-icon'; ico.setAttribute('aria-hidden', 'true'); ico.innerHTML = kind === 'error' ? ICONS.info : ICONS.inbox; box.appendChild(ico); }
    var t = document.createElement('div'); t.className = 'state-title'; t.textContent = title; box.appendChild(t);
    if (sub) { var s = document.createElement('div'); s.className = 'state-sub'; s.textContent = sub; box.appendChild(s); }
    if (withRetry) { var b = document.createElement('button'); b.type = 'button'; b.className = 'list-retry'; b.textContent = L('重新加载'); b.addEventListener('click', function () { refreshState(true); }); box.appendChild(b); }
    return box;
  }
  function renderRecent() {
    var records = data && data.records ? data.records : []; var latest = records[0] || null;
    el.recentBtn.disabled = !latest; el.recentBtn.type = 'button';
    if (!latest) {
      el.recentLabel.textContent = L('最近传输预览'); el.recentName.textContent = data ? L('暂无传输记录') : L('正在读取…'); el.recentBadge.hidden = true;
      el.recentBtn.setAttribute('aria-label', L('最近传输预览：暂无记录')); el.recentBtn.title = ''; return;
    }
    el.recentLabel.textContent = L('最近传输预览') + ' · ' + sourceLabel(latest);
    el.recentName.textContent = latest.title; el.recentBadge.hidden = !latest.unread;
    el.recentBtn.setAttribute('aria-label', LANG === 'en' ? 'Open recent transfer: ' + latest.title + (latest.unread ? ', unread' : '') : '打开最近传输预览：' + latest.title + (latest.unread ? '，未读' : ''));
    el.recentBtn.title = latest.title + ' · ' + formatBytes(latest.size);
  }
  function makeThumb(rec) {
    var thumb = document.createElement('span'); thumb.className = 'thumb type-' + (rec.type || 'file');
    if (rec && isInlineImage(rec)) {
      var img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = mediaUrl(rec);
      img.addEventListener('error', function () { thumb.textContent = ''; thumb.appendChild(iconNode('image')); });
      thumb.appendChild(img);
    } else thumb.appendChild(iconNode(rec.type || 'file'));
    return thumb;
  }
  function makeRow(rec, which) {
    var isFile = which === 'inbox';
    var row = document.createElement('div'); row.className = isFile ? 'file' : 'rec'; row.dataset.id = rec.id; row.dataset.kind = rec.type || 'file';
    var open = document.createElement('button'); open.type = 'button'; open.className = 'row-open';
    var sub = isFile ? sourceLabel(rec) + ' · ' + formatBytes(rec.size) + ' · ' + formatTime(rec.createdAt) : formatTime(rec.createdAt) + ' · ' + formatBytes(rec.size);
    var actionLabel;
    if (isFile) actionLabel = LANG === 'en' ? 'View ' + (rec.unread ? 'unread ' : '') + (rec.type === 'image' ? 'image' : kindLabel(rec.type).toLowerCase()) + ': ' + rec.title + ', ' + formatBytes(rec.size) + ', ' + sourceLabel(rec) + ', ' + formatTime(rec.createdAt) : '查看' + (rec.unread ? '未读' : '') + (rec.type === 'image' ? '图片' : kindLabel(rec.type)) + '：' + rec.title + '，' + formatBytes(rec.size) + '，' + sourceLabel(rec) + '，' + formatTime(rec.createdAt);
    else actionLabel = LANG === 'en' ? 'View sent item: ' + rec.title + ', ' + formatTime(rec.createdAt) + ', ' + formatBytes(rec.size) : '查看发送记录：' + rec.title + '，' + formatTime(rec.createdAt) + '，' + formatBytes(rec.size);
    open.setAttribute('aria-label', actionLabel); open.title = rec.title + '\n' + sub;
    if (!isFile) { var dir = document.createElement('span'); dir.className = 'dir out'; dir.textContent = L('发'); dir.setAttribute('aria-hidden', 'true'); open.appendChild(dir); }
    else open.appendChild(makeThumb(rec));
    var meta = document.createElement('span'); meta.className = isFile ? 'fmeta' : 'rinfo';
    var name = document.createElement('span'); name.className = isFile ? 'fname' : 'rname'; name.textContent = rec.title; name.title = rec.title;
    var sm = document.createElement('span'); sm.className = isFile ? 'fsub' : 'rsub'; sm.textContent = sub; sm.title = sub;
    meta.appendChild(name); meta.appendChild(sm); open.appendChild(meta);
    if (rec.unread) { var badge = document.createElement('span'); badge.className = 'newtag'; badge.textContent = L('新'); badge.setAttribute('aria-hidden', 'true'); open.appendChild(badge); }
    open.addEventListener('click', function () { selectForDisplay(rec.id); openPreview(rec); });
    row.appendChild(open);
    var x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.innerHTML = ICONS.x;
    x.setAttribute('aria-label', (SIDE === 'phone' && which === 'inbox' ? L('移除待接收文件：', 'Remove incoming file: ') : L('从本端记录隐藏：', 'Hide from this device: ')) + rec.title);
    x.title = SIDE === 'phone' && which === 'inbox' ? L('移除待接收文件') : L('仅从本端隐藏记录');
    x.disabled = deleting.has(rec.id);
    if (deleting.has(rec.id)) { x.setAttribute('aria-busy', 'true'); x.style.opacity = '.45'; }
    x.addEventListener('click', function () { removeRecord(rec, which, x); });
    row.appendChild(x);
    return row;
  }
  function selectForDisplay(id) { if (data && data.records.some(function (r) { return r.id === id; })) { selectedId = id; renderGallery(); renderRecent(); } }
  function emptyCopy(which) {
    if (filter === 'images' && data && data[which].length > 0) return [L('当前筛选下没有图片记录'), L('切回“全部记录”可以查看其他类型的真实记录。')];
    if (which === 'inbox') return IS_PC ? [L('接收列表是空的'), L('手机发来的文字、照片和文件会出现在这里。')] : [L('电脑没有待接收内容'), L('电脑发来内容后，会先出现在这里，再下载到本机。')];
    return [L('还没有发送记录'), IS_PC ? L('从上方发送坞发给手机的每一项都会记录在这里。') : L('从上方发送坞发给电脑的文字、照片和文件会记录在这里。')];
  }
  function renderList(which) {
    var box = which === 'inbox' ? el.inboxList : el.sentList; var count = which === 'inbox' ? el.inboxCount : el.sentCount;
    // 滚动策略：在顶部时跟随最新；离开顶部时以当前可见行为锚点，保留阅读位置并提示有新记录。自己刚发送成功时回到发送记录顶部。
    var oldTop = box.scrollTop; var oldRect = box.getBoundingClientRect();
    var oldRows = Array.prototype.slice.call(box.children).filter(function (c) { return c.dataset && c.dataset.id; });
    var oldIds = new Set(oldRows.map(function (c) { return c.dataset.id; })); var oldFilter = box.dataset.filter || '';
    var anchorId = null, anchorOffset = 0;
    if (oldRows.length && oldTop > 2) {
      for (var ai = 0; ai < oldRows.length; ai++) { var ar = oldRows[ai].getBoundingClientRect(); if (ar.bottom > oldRect.top + 0.5) { anchorId = oldRows[ai].dataset.id; anchorOffset = ar.top - oldRect.top; break; } }
    }
    box.textContent = ''; box.setAttribute('aria-busy', 'false');
    if (!data) {
      var list = loadError ? stateNode('error', L('无法读取真实记录'), friendly(loadError) + L('。草稿仍在本机保留。', '. Your draft is still kept on this device.'), true) : stateNode('loading', L('正在读取真实记录…'), '');
      box.appendChild(list); if (count) count.textContent = loadError ? L('未连接') : L('读取中'); box.scrollTop = 0; box.dataset.filter = ''; return;
    }
    if (!data.historyAvailable && (which === 'sent' || IS_PC)) {
      box.appendChild(stateNode('error', L('历史记录文件不可读取'), L('原文件已保留，本端不会覆盖或清空它。请先备份并修复记录文件，然后刷新。'), true));
      if (count) count.textContent = L('暂不可用'); box.scrollTop = 0; box.dataset.filter = filter; return;
    }
    var src = Array.isArray(data[which]) ? data[which] : []; var list2 = filtered(src);
    if (count) count.textContent = LANG === 'en' ? String(list2.length) + (list2.length === 1 ? ' item' : ' items') : String(list2.length) + (which === 'inbox' ? ' 项' : ' 条');
    if (!list2.length) {
      var copy = emptyCopy(which); var state = stateNode('empty', copy[0], copy[1], false);
      state.querySelector('.state-icon').innerHTML = filter === 'images' && src.length ? ICONS.image : (which === 'inbox' ? ICONS.inbox : ICONS.sent);
      box.appendChild(state); box.scrollTop = 0; box.dataset.filter = filter; return;
    }
    var frag = document.createDocumentFragment(); list2.forEach(function (rec) { frag.appendChild(makeRow(rec, which)); }); box.appendChild(frag);
    box.dataset.filter = filter;
    var pin = which === 'sent' && pinSentOnNextRender;
    if (pin) pinSentOnNextRender = false;
    if (!pin && oldRows.length && oldTop > 2 && oldFilter === filter) {
      box.scrollTop = 0;
      var target = null; Array.prototype.forEach.call(box.children, function (c) { if (c.dataset && c.dataset.id === anchorId) target = c; });
      if (target) { var rel = target.getBoundingClientRect().top - box.getBoundingClientRect().top; box.scrollTop = Math.max(0, rel - anchorOffset); }
      else box.scrollTop = Math.min(oldTop, Math.max(0, box.scrollHeight - box.clientHeight));
      var hasNew = list2.some(function (r) { return !oldIds.has(r.id); });
      if (hasNew) toast(L('有新记录到达；已保留你当前的阅读位置，回到该列表顶部可查看最新内容。'), 'success', 3200);
    } else box.scrollTop = 0;
  }
  function renderLists() { renderList('inbox'); renderList('sent'); renderRecent(); }
  function applyFilter(next) {
    if (next === filter) return;
    filter = next;
    el.filterImagesBtn.setAttribute('aria-pressed', filter === 'images' ? 'true' : 'false');
    el.filterAllBtn.setAttribute('aria-pressed', filter === 'all' ? 'true' : 'false');
    renderLists();
    toast(filter === 'images' ? L('仅显示图片记录；未读状态不变。') : L('显示全部类型的记录。'), 'success', 1600);
  }
  async function removeRecord(rec, which, btn) {
    if (deleting.has(rec.id)) return;
    deleting.add(rec.id); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    var phonePending = SIDE === 'phone' && which === 'inbox';
    try {
      if (phonePending) await apiJson('DELETE', '/item/' + encodeURIComponent(rec.queueItemId || rec.id));
      else await apiJson('DELETE', '/api/history/' + encodeURIComponent(rec.id));
      if (data) {
        ['inbox','sent','records'].forEach(function (k) { data[k] = (data[k] || []).filter(function (r) { return r.id !== rec.id; }); });
        if (selectedId === rec.id) { selectedId = data.records.length ? data.records[0].id : null; renderGallery(); }
        renderLists();
      }
      if (phonePending) toast(LANG === 'en' ? 'Removed incoming item "' + shorten(rec.title, 24) + '". Its temporary file was deleted from the PC queue; the original file on the PC is unaffected.' : '已移除待接收项“' + shorten(rec.title, 24) + '”；电脑待手机接收队列中的该暂存文件已删除，电脑原文件不受影响。', 'success', 3800);
      else if (SIDE === 'phone') toast(LANG === 'en' ? 'Hid sent item "' + shorten(rec.title, 24) + '" on this phone. What the PC received is unaffected.' : '已从手机端隐藏发送记录“' + shorten(rec.title, 24) + '”；电脑收到的内容不受影响。', 'success', 3600);
      else if (which === 'inbox') toast(L('已从电脑端接收列表隐藏“') + shorten(rec.title, 24) + L('”；接收到的文件仍保留在本机接收文件夹。'), 'success', 3800);
      else toast(L('已从电脑端发送记录隐藏“') + shorten(rec.title, 24) + L('”；不会撤回或删除手机端内容。'), 'success', 3800);
    } catch (e) { toast((phonePending ? L('移除待接收文件失败：') : L('隐藏记录失败：')) + friendly(e), 'error'); }
    finally { deleting.delete(rec.id); if (btn.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); } queueRefresh(); }
  }

  // ---------- Real local preview modal and menu actions ----------
  function setModalOpen(on) {
    modalOpen = on; el.modalBackdrop.hidden = !on; document.body.classList.toggle('modal-open', on);
  }
  function resetModal(title, eyebrow, meta) {
    el.modalTitle.textContent = title || '';
    el.modalMeta.textContent = meta || '';
    el.modalMeta.dataset.eyebrow = eyebrow || '';
    el.modalBody.textContent = ''; el.modalFoot.textContent = '';
  }
  function plainStage(kind, title, sub) {
    var stage = document.createElement('div'); stage.className = 'modal-stage plain';
    var ico = document.createElement('span'); ico.setAttribute('aria-hidden', 'true'); ico.innerHTML = ICONS[kind] || ICONS.file; stage.appendChild(ico);
    var t = document.createElement('div'); t.className = 'plain-title'; t.textContent = title; stage.appendChild(t);
    if (sub) { var s = document.createElement('div'); s.className = 'plain-sub'; s.textContent = sub; stage.appendChild(s); }
    return stage;
  }
  function showModal(contentTitle, eyebrow, meta) {
    resetModal(contentTitle, eyebrow, meta);
    document.querySelector('.modal-eyebrow').textContent = eyebrow || '';
    setModalOpen(true);
    // 同步移交焦点，后台标签页不依赖可能被节流的 requestAnimationFrame。
    el.modalClose.focus();
  }
  function closeModal() {
    if (!modalOpen) return;
    var returnRecordId = modalRecordId;
    setModalOpen(false); modalRecordId = null; modalMode = '';
    el.modalBody.textContent = ''; el.modalFoot.textContent = '';
    var f = lastFocused; lastFocused = null;
    if (f && typeof f.focus === 'function' && f.isConnected) { try { f.focus(); } catch (e) {} }
    else {
      // 打开未读项会持久化已读并重绘列表，旧按钮已脱离文档；归还焦点到同一记录的新行打开按钮。
      var replacement = null;
      if (returnRecordId) { var rows = document.querySelectorAll('#inboxList>[data-id], #sentList>[data-id]'); for (var ri = 0; ri < rows.length; ri++) if (rows[ri].dataset.id === returnRecordId) { replacement = rows[ri].querySelector('.row-open'); break; } }
      if (replacement) replacement.focus(); else el.refreshBtn.focus();
    }
  }
  function closeButton(label) { var b = document.createElement('button'); b.type = 'button'; b.className = 'clay-btn'; b.textContent = label || L('关闭'); b.addEventListener('click', closeModal); return b; }
  function downloadButton(rec) {
    // Safari 普通页面：先完整取回原文件，再用同源 Blob + download 交给 Safari，不导航当前应用页。
    // 主屏幕独立图标没有 Safari 的下载界面：按钮只说明方法，不触发 Blob/附件预览，也不谎报保存成功。
    if (IS_IOS) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'clay-btn primary';
      var label = IS_IOS_STANDALONE
        ? (rec.type === 'video' ? L('如何下载视频', 'How to download video') : L('查看下载方法', 'How to download'))
        : rec.type === 'video' ? L('下载原视频到“文件”', 'Download video to Files')
        : rec.type === 'image' ? L('下载原图到“文件”', 'Download photo to Files')
        : L('下载原文件到“文件”', 'Download file to Files');
      b.innerHTML = ICONS.download; b.appendChild(document.createTextNode(label));
      b.setAttribute('aria-label', IS_IOS_STANDALONE ? L('查看如何用 Safari 下载：', 'How to download in Safari: ') + rec.title : L('下载原文件到“文件”：', 'Download original to Files: ') + rec.title);
      b.addEventListener('click', function () { saveOnIOS(rec, b); });
      return b;
    }
    var a = document.createElement('a'); a.className = 'clay-btn primary'; a.href = mediaUrl(rec, true); a.setAttribute('download', rec.title || L('文件'));
    a.innerHTML = ICONS.download; a.appendChild(document.createTextNode(L('下载到本机'))); a.setAttribute('aria-label', L('下载原文件：', 'Download original file: ') + rec.title);
    return a;
  }
  async function saveOnIOS(rec, btn) {
    if (btn.disabled) return;
    var name = rec.title || rec.name || L('文件');
    // 不读取网络、不创建 Blob URL，更不把独立快捷页顶层导航到文件预览：那里没有返回按钮。
    if (IS_IOS_STANDALONE) {
      var hint = rec.type === 'image'
        ? L('独立主屏幕图标不能调用 Safari 的原生下载。长按图片可选择“存储到照片”；要下载原图文件，请用 Safari 打开红豆传输后再点下载。', 'A home-screen web app cannot use Safari downloads. Touch and hold the image to save it to Photos; to download the original file, open Hongdou Transfer in Safari and tap the download button there.')
        : rec.type === 'video'
        ? L('独立主屏幕图标没有 Safari 的下载界面，不能把原视频存进“文件”。请用 Safari 打开红豆传输，点开这个视频，再点“下载原视频到‘文件’”；完成后在“文件”App 的“下载”里查看。', 'This home-screen app has no Safari download interface, so it cannot save the original video to Files. Open Hongdou Transfer in Safari, open this video, then tap Download video to Files. The file will appear in the Files app under Downloads.')
        : L('独立主屏幕图标不能调用 Safari 的原生下载。请用 Safari 打开红豆传输，再点开原文件并下载到“文件”。', 'This home-screen app cannot use Safari downloads. Open Hongdou Transfer in Safari, then open the original file and download it to Files.');
      toast(hint, 'warn', 10000);
      return;
    }
    btn.disabled = true; btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true');
    try {
      // 普通 Safari 页面：先完整取回原文件，再由同源 Blob + download 交给 Safari 原生下载。
      var res = await fetch(mediaUrl(rec, true), { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) throw makeError(L('下载失败（HTTP ' + res.status + '）', 'Download failed (HTTP ' + res.status + ')'), { status: res.status });
      var blob = await res.blob();
      var blobUrl = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = blobUrl; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }, 60000);
      if (rec.type === 'video') toast(L('原视频已交给 Safari 下载；完成后在“文件”App 的“下载”里查看，不会自动进入相册。需要存入相册时，请在“文件”里打开视频，点分享按钮后选择“存储视频”。', 'The original video was handed to Safari to download. When it finishes, open Files > Downloads; it does not enter Photos automatically. To add it to Photos, open the video in Files, tap Share, then Save Video.'), 'success', 9000);
      else toast(L('原文件已交给 Safari 下载；完成后在“文件”App 的“下载”里查看。', 'The original file was handed to Safari to download. When it finishes, find it in Files > Downloads.'), 'success', 5600);
    } catch (e) {
      toast(L('无法下载到“文件”：' + friendly(e), 'Could not download to Files: ' + friendly(e)), 'error', 4600);
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.classList.remove('busy'); btn.removeAttribute('aria-busy'); }
    }
  }
  // ---------- 两端文字预览：复制完整原文（Clipboard API + 非安全上下文的选区回退） ----------
  var COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>';
  var COPIED_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.4 4.4L19 7.5"/></svg>';
  async function writeClipboardText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
    }
    // 非安全上下文或权限被拒时的回退：只复制已经加载到预览框的原文，不读取其他剪贴板内容。
    var area = document.createElement('textarea'); area.value = text; area.setAttribute('readonly', ''); area.setAttribute('aria-hidden', 'true');
    area.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    var previous = document.activeElement; document.body.appendChild(area); area.focus(); area.select();
    try { area.setSelectionRange(0, text.length); } catch (e) {}
    var ok = false;
    try { ok = document.execCommand('copy'); }
    finally { area.remove(); if (previous && previous.isConnected && typeof previous.focus === 'function') { try { previous.focus(); } catch (e) {} } }
    return ok;
  }
  function copyTextButton(text) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'clay-btn copy-btn';
    b.title = L('复制预览框内的全部文字'); b.setAttribute('aria-label', L('复制预览框内的文字'));
    function paint(copied) { b.innerHTML = (copied ? COPIED_ICON : COPY_ICON) + '<span>' + (copied ? L('已复制') : L('复制')) + '</span>'; }
    var resetTimer = 0; paint(false);
    b.addEventListener('click', async function () {
      if (!text || b.classList.contains('busy')) return;
      clearTimeout(resetTimer); paint(false); b.classList.remove('copied'); b.classList.add('busy'); b.disabled = true;
      try {
        var ok = await writeClipboardText(text);
        if (!ok) throw makeError(L('当前浏览器未允许写入剪贴板'));
        b.classList.remove('busy'); b.classList.add('copied'); b.disabled = false; paint(true);
        toast(L('已复制预览框内的全部文字。'), 'success', 2200);
        resetTimer = setTimeout(function () { if (!b.isConnected) return; b.classList.remove('copied'); paint(false); }, 1800);
      } catch (e) {
        b.classList.remove('busy'); b.disabled = false; paint(false);
        toast(L('复制失败，请选中框内文字后按 Ctrl+C 再试。'), 'error', 4200);
      }
    });
    return b;
  }
  async function openLocalRecord(rec, btn) {
    if (!rec || !IS_PC) return;
    if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    try {
      var res = await apiJson('POST', '/api/records/' + encodeURIComponent(rec.id) + '/open', {});
      if (res.launched) toast(L(res.custom ? '已在资源管理器中打开你指定的定位文件夹。' : '已在本机资源管理器中定位并选中文件。'), 'success', 2600);
      else toast(L(res.custom ? '已调用打开自定义定位文件夹动作；当前为测试模式，未实际启动资源管理器窗口。' : '已调用本机打开动作；当前为测试模式，未实际启动资源管理器窗口。'), 'warn', 3600);
    } catch (e) { toast(L('无法打开资源管理器：') + friendly(e), 'error', 4200); }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('busy'); } }
  }
  function openLocalButton(rec) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'clay-btn primary'; b.innerHTML = ICONS.external; b.appendChild(document.createTextNode(L('在资源管理器中显示')));
    b.title = L('打开本机文件所在位置并选中它');
    b.addEventListener('click', function () { openLocalRecord(rec, b); }); return b;
  }
  async function openPreview(rec) {
    lastFocused = document.activeElement; modalMode = 'preview'; modalRecordId = rec.id;
    var eyebrow = (rec.from === SIDE ? L('发送记录') : L('接收记录')) + ' · ' + sourceLabel(rec);
    var metaParts = [formatAbsolute(rec.createdAt), formatBytes(rec.size), rec.type === 'text' ? L('文字') : kindLabel(rec.type)];
    if (rec.unread) metaParts.push(L('未读'));
    showModal(rec.title, eyebrow, metaParts.join(' · '));
    var stage; var copySource = null;
    if (!rec.available) {
      el.modalBody.appendChild(plainStage(rec.type || 'file', L('原文件当前不可用'), L('记录仍真实保留；对应的本机或暂存文件已不存在。可能已被移动、删除或尚未同步。', IS_PC ? 'The transfer record is still here, but the file it points to is missing. It may have been moved, deleted or not synced yet.' : 'The transfer record is still here, but the local or temporary file is missing. It may have been moved, deleted or not synced yet.')));
    } else if (rec.type === 'image') {
      if (!isInlineImage(rec)) el.modalBody.appendChild(plainStage('image', L('此图片格式暂不内嵌预览'), L('可使用下方按钮保存原文件，再用本机相册或图像应用查看。', IS_PC ? 'Use the button below to locate the original in File Explorer, then open it with an image app.' : 'Use the button below to save the original, then open it with Photos or another app.')));
      else {
        stage = document.createElement('div'); stage.className = 'modal-stage';
        var img = document.createElement('img'); img.src = mediaUrl(rec); img.alt = rec.title; img.decoding = 'async';
        img.addEventListener('error', function () { stage.remove(); el.modalBody.appendChild(plainStage('image', L('图片无法解码或暂不可用'), L('可使用下方按钮保存原文件后查看。', IS_PC ? 'Use the button below to locate the original in File Explorer, then open it with an image app.' : 'Use the button below to save the original, then view it.'))); });
        stage.appendChild(img); el.modalBody.appendChild(stage);
      }
    } else if (rec.type === 'video') {
      stage = document.createElement('div'); stage.className = 'modal-stage';
      var video = document.createElement('video'); video.controls = true; video.preload = 'metadata'; video.playsInline = true; video.src = mediaUrl(rec); video.setAttribute('aria-label', L('视频预览：', 'Video preview: ') + rec.title);
      video.addEventListener('error', function () { stage.remove(); el.modalBody.appendChild(plainStage('video', L('浏览器无法播放此视频格式'), L('可使用下方按钮保存原文件后播放。', IS_PC ? 'Use the button below to locate the original in File Explorer, then play it with a local app.' : 'Use the button below to save the original, then play it with another app.'))); });
      stage.appendChild(video); el.modalBody.appendChild(stage);
    } else if (rec.type === 'audio') {
      stage = document.createElement('div'); stage.className = 'modal-stage';
      var audio = document.createElement('audio'); audio.controls = true; audio.preload = 'metadata'; audio.src = mediaUrl(rec); audio.setAttribute('aria-label', L('音频预览：', 'Audio preview: ') + rec.title);
      audio.addEventListener('error', function () { stage.remove(); el.modalBody.appendChild(plainStage('audio', L('浏览器无法播放此音频格式'), L('可使用下方按钮保存原文件后播放。', IS_PC ? 'Use the button below to locate the original in File Explorer, then play it with a local app.' : 'Use the button below to save the original, then play it with another app.'))); });
      stage.appendChild(audio); el.modalBody.appendChild(stage);
    } else if (rec.type === 'text') {
      var pre = document.createElement('pre'); pre.className = 'modal-text'; pre.textContent = L('正在读取完整内容…'); pre.setAttribute('aria-busy', 'true'); el.modalBody.appendChild(pre);
      try {
        var txt = await apiJson('GET', '/api/records/' + encodeURIComponent(rec.id) + '/text');
        if (modalOpen && modalRecordId === rec.id) {
          var fullText = typeof txt.text === 'string' ? txt.text : '';
          pre.textContent = fullText.length ? fullText : L('（空文本）'); pre.removeAttribute('aria-busy');
          if (fullText.length) copySource = fullText;
        }
      } catch (e) {
        if (modalOpen && modalRecordId === rec.id) { pre.remove(); el.modalBody.appendChild(plainStage('text', L('完整文字读取失败'), friendly(e) + L('。可稍后重新打开此记录。', '. You can reopen this record later.'))); }
      }
      // 读取期间弹窗被关闭或已切换到其他记录：不再向新弹窗追加旧操作的按钮。
      if (!modalOpen || modalRecordId !== rec.id) return;
    } else {
      el.modalBody.appendChild(plainStage(rec.type || 'file', L('此类型文件不内嵌预览'), LANG === 'en' ? 'This is a ' + kindLabel(rec.type).toLowerCase() + ' file. ' + (IS_PC ? 'Use the button below to locate it in File Explorer, then open it with a local app.' : 'Download it to this device, then open it with a suitable app.') : '这是真实的' + kindLabel(rec.type) + '文件。' + (IS_PC ? '请使用下方按钮在资源管理器中定位它，再用本机应用打开。' : '请先下载到本机，再用相应应用打开。')));
    }
    el.modalFoot.appendChild(closeButton(L('关闭')));
    if (rec.type === 'text' && copySource !== null) el.modalFoot.appendChild(copyTextButton(copySource));
    if (IS_PC) { if (rec.available) el.modalFoot.appendChild(openLocalButton(rec)); }
    else if (rec.available) el.modalFoot.appendChild(downloadButton(rec));
    if (rec.unread) markRead(rec);
  }
  async function openInbox(btn) {
    if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    try {
      var res = await apiJson('POST', '/api/open-inbox', {});
      if (res.launched) toast(L(res.custom ? '已在资源管理器中打开你指定的定位文件夹。' : '已在资源管理器中打开本机接收文件夹。'), 'success', 2600);
      else toast(L(res.custom ? '已调用打开自定义定位文件夹动作；当前为测试模式，未实际启动资源管理器窗口。' : '已调用打开接收文件夹动作；当前为测试模式，未实际启动资源管理器窗口。'), 'warn', 3600);
    } catch (e) { toast(L('无法打开文件夹：') + friendly(e), 'error', 4200); }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('busy'); } }
  }
  function infoRow(dl, term, value) { var dt = document.createElement('dt'); dt.textContent = term; var dd = document.createElement('dd'); dd.textContent = value == null || value === '' ? L('未知') : String(value); dl.appendChild(dt); dl.appendChild(dd); }
  function openInfoModal() {
    lastFocused = el.menuBtn; modalMode = 'info'; modalRecordId = null;
    showModal(L('本机与连接信息', 'This PC & connection'), L('电脑端 · 真实运行状态'), L('以下信息来自当前互传服务与浏览器，不包含访问令牌。'));
    var dl = document.createElement('dl'); dl.className = 'info-grid';
    infoRow(dl, L('应用版本'), data ? data.version : L('尚未连接'));
    infoRow(dl, L('运行角色'), L('电脑端 · 本机管理页'));
    infoRow(dl, L('本机名称'), data && data.server ? data.server.hostname : L('尚未读取'));
    infoRow(dl, L('操作系统'), data && data.server ? data.server.platform + (data.server.release ? ' ' + data.server.release : '') : L('尚未读取'));
    infoRow(dl, L('当前网络类型'), data && data.network ? networkDisplay(data.network) : L('尚未读取'));
    infoRow(dl, L('接收文件夹'), data && data.local ? data.local.inboxPath : L('尚未读取'));
    infoRow(dl, L('文件夹状态'), data && data.local ? (data.local.inboxExists ? L('可访问') : L('当前不存在')) : L('尚未读取'));
    var locator = data && data.local ? data.local.locator : null;
    infoRow(dl, L('资源管理器定位'), locator && locator.custom ? (L('自定义 · ') + locator.folder + (locator.exists ? '' : L('（当前不可访问）'))) : L('默认 · 跟随每条记录的实际位置'));
    infoRow(dl, L('历史记录文件'), data ? (data.historyAvailable ? L('可读写') : L('原文件不可读，已保护未覆盖')) : L('尚未读取'));
    el.modalBody.appendChild(dl);
    var note = document.createElement('p'); note.className = 'info-note'; note.textContent = L('令牌只用于当前私有页面地址，不在此面板显示，也不会写入服务日志。接收文件夹和记录保存在这台电脑的互传运行目录或其配置位置；从这里修改会真实影响本机数据。');
    el.modalBody.appendChild(note);
    el.modalFoot.appendChild(closeButton(L('关闭')));
    var open = document.createElement('button'); open.type = 'button'; open.className = 'clay-btn primary'; open.innerHTML = ICONS.folder; open.appendChild(document.createTextNode(L('打开接收文件夹', 'Open receive folder')));
    if (!data || !data.local || !data.local.inboxExists) { open.disabled = true; open.title = L('接收文件夹当前不存在'); }
    open.addEventListener('click', function () { openInbox(open); }); el.modalFoot.appendChild(open);
  }
  function openLocatorSettings() {
    if (!IS_PC) return;
    lastFocused = el.menuBtn; modalMode = 'locator'; modalRecordId = null;
    showModal(L('自定义定位文件夹'), L('电脑端 · 资源管理器定位'), L('指定一个准确的文件夹后，「打开本机接收文件夹」和记录的「在资源管理器中显示」都会直接打开它。留空保存或恢复默认，则继续跟随每条记录的实际位置。'));
    var locator = data && data.local && data.local.locator ? data.local.locator : { custom: false, folder: '', exists: false };
    var defaultFolder = data && data.local ? data.local.inboxPath : '';
    var form = document.createElement('form'); form.className = 'locator-form'; form.noValidate = true;
    var status = document.createElement('div'); status.className = 'locator-status' + (locator.custom && !locator.exists ? ' warn' : locator.custom ? ' custom' : '');
    var statusDot = document.createElement('span'); statusDot.className = 'locator-status-dot'; statusDot.setAttribute('aria-hidden', 'true'); status.appendChild(statusDot);
    var statusCopy = document.createElement('div'); statusCopy.className = 'locator-status-copy';
    var statusTitle = document.createElement('div'); statusTitle.className = 'locator-status-title'; statusTitle.textContent = locator.custom ? (locator.exists ? L('当前使用自定义定位文件夹') : L('当前自定义定位文件夹不可访问')) : L('当前使用默认定位');
    var statusPath = document.createElement('div'); statusPath.className = 'locator-status-path'; statusPath.textContent = locator.custom ? locator.folder : L('菜单打开接收文件夹；记录按钮定位并尽量选中对应文件。'); statusCopy.appendChild(statusTitle); statusCopy.appendChild(statusPath); status.appendChild(statusCopy); form.appendChild(status);
    var label = document.createElement('label'); label.className = 'locator-label'; label.htmlFor = 'locatorInput'; label.textContent = L('定位文件夹路径'); form.appendChild(label);
    var input = document.createElement('input'); input.type = 'text'; input.id = 'locatorInput'; input.className = 'locator-input'; input.value = locator.custom ? locator.folder : ''; input.placeholder = L('输入或粘贴完整文件夹路径，例如 D:\\手机接收'); input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('aria-describedby', 'locatorHint locatorMessage'); form.appendChild(input);
    if (defaultFolder) { var fill = document.createElement('button'); fill.type = 'button'; fill.className = 'locator-fill'; fill.innerHTML = ICONS.folder; fill.appendChild(document.createTextNode(L('填入当前接收文件夹'))); fill.title = defaultFolder; fill.addEventListener('click', function () { input.value = defaultFolder; input.focus(); input.setSelectionRange(input.value.length, input.value.length); setMessage(L('已填入当前接收文件夹，点击「保存设置」后生效。'), ''); }); form.appendChild(fill); }
    var hint = document.createElement('p'); hint.className = 'locator-hint'; hint.id = 'locatorHint'; hint.textContent = L('请输入这台电脑上的完整文件夹路径（带盘符或网络共享路径均可）。可直接粘贴资源管理器「复制为路径」带引号的内容。保存时会检查文件夹是否存在，不会移动或改动里面的文件。'); form.appendChild(hint);
    var message = document.createElement('div'); message.className = 'locator-message'; message.id = 'locatorMessage'; message.setAttribute('role', 'status'); message.setAttribute('aria-live', 'polite'); form.appendChild(message);
    function setMessage(text, tone) { message.textContent = text || ''; message.className = 'locator-message' + (tone ? ' ' + tone : ''); }
    var foot = document.createElement('div'); foot.className = 'locator-actions';
    var reset = document.createElement('button'); reset.type = 'button'; reset.className = 'clay-btn locator-reset'; reset.textContent = L('恢复默认'); reset.disabled = !locator.custom; reset.title = locator.custom ? L('恢复为跟随每条记录的实际位置') : L('当前已是默认定位'); foot.appendChild(reset);
    var spacer = document.createElement('span'); spacer.className = 'locator-spacer'; foot.appendChild(spacer);
    var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'clay-btn'; cancel.textContent = L('关闭'); cancel.addEventListener('click', closeModal); foot.appendChild(cancel);
    var save = document.createElement('button'); save.type = 'submit'; save.className = 'clay-btn primary locator-save'; save.textContent = L('保存设置'); foot.appendChild(save);
    form.appendChild(foot);
    var busy = false;
    async function persist(value, trigger) {
      if (busy) return; busy = true; input.disabled = true; save.disabled = true; reset.disabled = true; trigger.classList.add('busy'); setMessage(L('正在检查并保存…'), '');
      try {
        var res = await apiJson('POST', '/api/locator-settings', { folder: value });
        busy = false;
        if (data && data.local) data.local.locator = res.locator;
        toast(L(res.locator.custom ? '已保存：资源管理器定位将打开你指定的文件夹。' : '已恢复默认定位：将按记录的实际位置打开。'), 'success', 3200); closeModal(); refreshState(false);
      } catch (e) { busy = false; input.disabled = false; save.disabled = false; reset.disabled = !(data && data.local && data.local.locator && data.local.locator.custom); trigger.classList.remove('busy'); input.setAttribute('aria-invalid', 'true'); setMessage(friendly(e), 'error'); toast(L('定位文件夹未保存：') + friendly(e), 'error', 4200); input.focus(); }
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); input.removeAttribute('aria-invalid'); persist(input.value, save); });
    reset.addEventListener('click', function () { input.removeAttribute('aria-invalid'); persist('', reset); });
    input.addEventListener('input', function () { input.removeAttribute('aria-invalid'); if (message.textContent && message.classList.contains('error')) setMessage('', ''); });
    el.modalBody.appendChild(form); input.focus(); input.select();
  }
  function closeMenu(restoreFocus) {
    if (!menuOpen) return; menuOpen = false; el.deskMenu.hidden = true; el.menuBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) el.menuBtn.focus();
  }
  function openMenu() {
    if (!IS_PC || menuOpen) return; menuOpen = true; el.deskMenu.hidden = false; el.menuBtn.setAttribute('aria-expanded', 'true');
    el.menuRefresh.focus();
  }

  // ---------- Draft persistence: immediate local text, IndexedDB file blobs, attempt key ----------
  function openDraftDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      var req = indexedDB.open('huchuan-local-drafts-v1', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('drafts')) req.result.createObjectStore('drafts'); };
      req.onsuccess = function () { resolve(req.result); }; req.onerror = function () { reject(req.error || new Error('IndexedDB open failed')); };
    });
  }
  function getDb() { if (!dbPromise) dbPromise = openDraftDb(); return dbPromise; }
  function draftRequest(mode, action) {
    return getDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('drafts', mode); var store = tx.objectStore('drafts'); var output;
        try { output = action(store); } catch (e) { reject(e); return; }
        tx.oncomplete = function () { resolve(output && 'result' in output ? output.result : undefined); };
        tx.onerror = function () { reject(tx.error || new Error(L('草稿存储失败'))); }; tx.onabort = function () { reject(tx.error || new Error(L('草稿存储被中止'))); };
      });
    });
  }
  function draftWarnOnce(e) {
    if (draftWarned) return; draftWarned = true;
    var quota = e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')));
    toast(quota ? L('浏览器草稿存储空间不足：当前草稿仍在页面中；刷新后较大的附件可能无法恢复，请尽快发送或先保留原文件。') : L('浏览器本地草稿存储暂不可用：当前草稿仍在页面中，但刷新后可能丢失。'), 'warn', 5000);
  }
  function persistTextLocal() {
    try { localStorage.setItem(TEXT_KEY, el.msg.value); } catch (e) { draftWarnOnce(e); }
  }
  function storeAttempt() {
    try {
      if (attempt) localStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt)); else localStorage.removeItem(ATTEMPT_KEY);
    } catch (e) {}
  }
  function enqueueDraftSnapshot(snapshot) {
    var gen = draftGeneration;
    draftWrite = draftWrite.then(function () {
      if (gen !== draftGeneration) return;
      return draftRequest('readwrite', function (store) { store.put(snapshot, SIDE); });
    }).catch(function (e) { draftWarnOnce(e); });
    return draftWrite;
  }
  function persistDraftNow() {
    var gen = draftGeneration;
    var snapshot = { savedAt: Date.now(), text: el.msg.value, items: pending.map(function (p) { return { key: p.key, name: p.file.name, type: p.file.type, lastModified: p.file.lastModified, blob: p.file }; }) };
    return enqueueDraftSnapshot(snapshot);
  }
  function scheduleDraftPersist() {
    clearTimeout(draftTimer); draftTimer = setTimeout(function () { draftTimer = 0; persistDraftNow(); }, 180);
  }
  function clearPersistedDraft() {
    draftGeneration++; clearTimeout(draftTimer); draftTimer = 0;
    try { localStorage.setItem(TEXT_KEY, ''); localStorage.setItem(CLEAR_KEY, String(Date.now())); localStorage.removeItem(ATTEMPT_KEY); } catch (e) {}
    draftWrite = draftWrite.then(function () { return draftRequest('readwrite', function (store) { store.delete(SIDE); }); }).catch(function () {});
  }
  async function loadDraft() {
    var localText = null, clearedAt = 0, storedAttempt = null;
    try { localText = localStorage.getItem(TEXT_KEY); clearedAt = Number(localStorage.getItem(CLEAR_KEY)) || 0; storedAttempt = JSON.parse(localStorage.getItem(ATTEMPT_KEY) || 'null'); } catch (e) {}
    var rec = null;
    try { rec = await draftRequest('readonly', function (store) { return store.get(SIDE); }); } catch (e) { if (localText) draftWarnOnce(e); }
    if (rec && rec.savedAt && rec.savedAt <= clearedAt) rec = null;
    var restoredText = localText !== null ? localText : (rec && typeof rec.text === 'string' ? rec.text : '');
    if (restoredText) { el.msg.value = restoredText; autoGrow(); }
    if (rec && Array.isArray(rec.items) && pending.length === 0) {
      var sum = 0;
      for (var i = 0; i < rec.items.length && pending.length < MAX_FILES; i++) {
        var it = rec.items[i]; if (!it || !it.blob || typeof it.name !== 'string') continue;
        var size = Number(it.blob.size) || 0; if (size > MAX_FILE || sum + size > MAX_TOTAL) continue;
        var file; try { file = new File([it.blob], it.name, { type: it.type || '', lastModified: Number(it.lastModified) || Date.now() }); } catch (e) { continue; }
        var restoredKind = classifyFile(file.name, file.type); var restoredUrl = null; if (restoredKind === 'image') { try { restoredUrl = URL.createObjectURL(file); } catch (e) {} }
        pending.push({ key: 'restored-' + (++entrySeq) + '-' + i, file: file, kind: restoredKind, url: restoredUrl }); sum += size;
      }
      renderQueue();
    }
    if (storedAttempt && storedAttempt.key && storedAttempt.signature === signature() && restoredText === el.msg.value) { attempt = { key: storedAttempt.key, signature: storedAttempt.signature, batchId: storedAttempt.batchId || null }; }
    else { attempt = null; try { localStorage.removeItem(ATTEMPT_KEY); } catch (e) {} }
  }
  function signature() { return JSON.stringify([el.msg.value, pending.map(function (p) { return [p.file.name, p.file.size, p.file.lastModified, p.kind]; })]); }

  // ---------- Composer queue and real file picker/drop ----------
  function classifyFile(name, type) {
    var ext = (String(name).match(/\.[^./]+$/) || [''])[0].toLowerCase(); var mime = String(type || '').toLowerCase();
    if (mime.indexOf('image/') === 0 || /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|heif|tiff?)$/.test(ext)) return 'image';
    if (mime.indexOf('video/') === 0 || /\.(mp4|m4v|mov|webm|mkv|avi|wmv|flv|3gp)$/.test(ext)) return 'video';
    if (mime.indexOf('audio/') === 0 || /\.(mp3|wav|ogg|m4a|flac|aac|opus|wma)$/.test(ext)) return 'audio';
    if (ext === '.txt' || ext === '.md' || ext === '.csv') return 'text';
    if (/\.(pdf|docx?|xlsx?|pptx?|rtf)$/.test(ext)) return 'document';
    if (/\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/.test(ext)) return 'archive';
    return 'file';
  }
  function autoGrow() {
    if (!el.msg) return;
    // 手机定稿输入卡：空态保留舒展的输入区（390 为 58px、窄屏 50px），随多行增长到 112px 后内部滚动；电脑端维持原逻辑。
    var cap = IS_PC ? MAX_INPUT : 112; var floor = IS_PC ? 35 : (window.innerWidth < 380 ? 50 : 58);
    el.msg.style.height = 'auto';
    var h = Math.min(el.msg.scrollHeight, cap); el.msg.style.height = Math.max(h, floor) + 'px';
    el.msg.style.overflowY = el.msg.scrollHeight > cap ? 'auto' : 'hidden';
  }
  function updateQueueOverflow() {
    if (!el.queue) return;
    el.queue.classList.toggle('has-overflow', el.queue.scrollWidth > el.queue.clientWidth + 1);
  }
  function renderQueue() {
    el.queue.textContent = '';
    pending.forEach(function (p) {
      var chip = document.createElement('div'); chip.className = 'attach ' + p.kind; chip.dataset.key = p.key;
      if (p.kind === 'image') {
        var img = document.createElement('img'); img.className = 'a-thumb'; img.alt = ''; img.src = p.url;
        img.addEventListener('error', function () { if (!img.isConnected) return; var ico = document.createElement('span'); ico.className = 'a-ico'; ico.setAttribute('aria-hidden', 'true'); ico.innerHTML = ICONS.image; img.replaceWith(ico); });
        chip.appendChild(img);
      } else { var ic = document.createElement('span'); ic.className = 'a-ico'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = ICONS[p.kind] || ICONS.file; chip.appendChild(ic); }
      var nm = document.createElement('span'); nm.className = 'a-name'; nm.textContent = p.file.name; nm.title = p.file.name + ' · ' + formatBytes(p.file.size); chip.appendChild(nm);
      var x = document.createElement('button'); x.type = 'button'; x.className = 'a-x'; x.innerHTML = ICONS.x; x.disabled = sending; x.setAttribute('aria-label', L('移除附件 ', 'Remove attachment ') + p.file.name); x.title = L('移除此附件'); x.addEventListener('click', function () { removePending(p.key); });
      chip.appendChild(x); el.queue.appendChild(chip);
    });
    el.queue.setAttribute('aria-label', LANG === 'en' ? pending.length + (pending.length === 1 ? ' attachment to send' : ' attachments to send') : '待发送附件，共 ' + pending.length + ' 项');
    updateQueueOverflow();
  }
  function cleanupUrl(p) { if (p && p.url) { try { URL.revokeObjectURL(p.url); } catch (e) {} p.url = null; } }
  function invalidateAttempt() {
    if (sending || !attempt) return;
    if (attempt.signature === signature()) return;
    var old = attempt; attempt = null; storeAttempt();
    if (old.batchId) apiJson('DELETE', '/api/transfers/' + encodeURIComponent(old.batchId)).catch(function () {});
  }
  async function removePending(key) {
    if (sending) return;
    var idx = pending.findIndex(function (p) { return p.key === key; }); if (idx < 0) return;
    var item = pending[idx]; pending.splice(idx, 1); cleanupUrl(item);
    invalidateAttempt(); renderQueue(); autoGrow(); await persistDraftNow();
  }
  async function addFiles(fileList, sourceKind, options) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var accepted = 0, duplicate = 0, tooMany = 0, tooLarge = 0, tooHeavy = 0;
    var sum = pending.reduce(function (s, p) { return s + p.file.size; }, 0);
    for (var i = 0; i < files.length; i++) {
      var f = files[i]; if (!f || typeof f.size !== 'number') continue;
      if (pending.some(function (p) { return p.file.name === f.name && p.file.size === f.size && p.file.lastModified === f.lastModified; })) { duplicate++; continue; }
      if (pending.length + accepted >= MAX_FILES) { tooMany++; continue; }
      if (f.size > MAX_FILE) { tooLarge++; continue; }
      if (sum + f.size > MAX_TOTAL) { tooHeavy++; continue; }
      var kind = classifyFile(f.name, f.type); var entry = { key: 'f' + (++entrySeq) + '-' + Date.now(), file: f, kind: kind, url: null };
      if (kind === 'image') { try { entry.url = URL.createObjectURL(f); } catch (e) { entry.url = null; } }
      pending.push(entry); accepted++; sum += f.size;
    }
    if (accepted) { invalidateAttempt(); renderQueue(); persistDraftNow(); autoGrow(); }
    var problems = [];
    if (LANG === 'en') {
      if (duplicate) problems.push(duplicate + (duplicate === 1 ? ' duplicate was' : ' duplicates were') + ' skipped (same name, size and modified time)');
      if (tooMany) problems.push(tooMany + ' exceeded the limit of ' + MAX_FILES + ' attachments per send');
      if (tooLarge) problems.push(tooLarge + ' exceeded the 2 GB per-file limit');
      if (tooHeavy) problems.push(tooHeavy + ' would make attachments exceed the 2 GB total limit');
      if (problems.length) toast((accepted ? 'Added ' + accepted + ' attachment' + (accepted === 1 ? '' : 's') + '; ' : 'No attachments added: ') + problems.join('; ') + '.', 'warn', 4200);
      else if (accepted && !(options && options.quiet)) toast('Added ' + accepted + ' attachment' + (accepted === 1 ? '' : 's') + ' to the send queue.', 'success', 1800);
    } else {
      if (duplicate) problems.push(duplicate + ' 个重复文件（名称、大小、修改时间相同）已跳过');
      if (tooMany) problems.push(tooMany + ' 个超出单次 ' + MAX_FILES + ' 个附件上限');
      if (tooLarge) problems.push(tooLarge + ' 个超过单文件 2 GB 上限');
      if (tooHeavy) problems.push(tooHeavy + ' 个使附件总量超过 2 GB 上限');
      if (problems.length) toast((accepted ? '已添加 ' + accepted + ' 个附件；' : '未添加附件：') + problems.join('；') + '。', 'warn', 4200);
      else if (accepted && !(options && options.quiet)) toast('已添加 ' + accepted + ' 个附件到待发送队列。', 'success', 1800);
    }
  }
  var ACCEPT = {
    attach: '', image: 'image/*,.heic,.heif,.avif', video: 'video/*',
    file: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.rtf,.zip,.rar,.7z,.tar,.gz,.json'
  };
  function onPick(kind) {
    if (sending) return;
    el.filePicker.accept = ACCEPT[kind] || ''; el.filePicker.multiple = true; el.filePicker.value = ''; el.filePicker.click();
  }
  // 手机专属：capture="environment" 请求系统/浏览器使用默认后置相机；image/* 为拍照，video/* 为录像。
  // 网页不能遥控原生相机界面里的模式转盘或点名第三方 App，所以用两个独立入口请求对应模式。
  function openNativeCapture(button, picker, accept) {
    if (sending || !button || !picker) return;
    picker.setAttribute('accept', accept); picker.setAttribute('capture', 'environment'); picker.multiple = false; picker.value = ''; picker.click();
  }
  function openCamera() { openNativeCapture(el.cameraBtn, el.cameraPicker, 'image/*'); }
  function openVideo() { openNativeCapture(el.videoBtn, el.videoPicker, 'video/*'); }
  // 拍完/录完返回的文件走同一条既有真实上传、原子提交与电脑接收目录落盘管线。只有原本没有任何草稿时才自动发送，绝不悄悄带走旧草稿。
  async function finishNativeCapture(picker, kind) {
    var chosen = Array.prototype.slice.call(picker.files || []); picker.value = '';
    if (!chosen.length || sending) return;
    var autoSend = !el.msg.value && pending.length === 0;
    await addFiles([chosen[0]], kind, { quiet: true });
    var captured = pending.length > 0 && pending[pending.length - 1].file === chosen[0];
    if (!captured) return;
    var isVideo = kind === 'video';
    if (autoSend) {
      toast(isVideo ? L('视频已录好，正在发送到电脑接收文件夹…', 'Video recorded. Sending it to your PC inbox…') : L('照片已拍好，正在发送到电脑接收文件夹…', 'Photo captured. Sending it to your PC inbox…'), 'success', 1800);
      await sendDraft();
    } else {
      toast(isVideo ? L('视频已录好并加入待发送队列。当前已有未发送草稿，请确认后点红色发送钮一起发送。', 'Video recorded and added to the queue. You already have an unsent draft: review it, then press the red send button to send them together.') : L('照片已拍好并加入待发送队列。当前已有未发送草稿，请确认后点红色发送钮一起发送。', 'Photo captured and added to the queue. You already have an unsent draft: review it, then press the red send button to send them together.'), 'warn', 5600);
    }
  }
  function onCameraCapture() { return finishNativeCapture(el.cameraPicker, 'image'); }
  function onVideoCapture() { return finishNativeCapture(el.videoPicker, 'video'); }
  function setSendingUI(on) {
    el.sendBtn.disabled = on; el.sendBtn.classList.toggle('busy', on); el.sendBtn.setAttribute('aria-busy', on ? 'true' : 'false');
    el.sendBtn.setAttribute('aria-label', on ? L('正在发送，请稍候') : (IS_PC ? L('发送到手机') : L('发送到电脑'))); el.sendBtn.title = on ? L('正在发送…') : (IS_PC ? L('发送到手机（Ctrl+Enter）') : L('发送到电脑（Ctrl+Enter）'));
    el.msg.readOnly = on; el.msg.setAttribute('aria-busy', on ? 'true' : 'false');
    el.dock.querySelector('.composer').classList.toggle('busy', on);
    Array.prototype.forEach.call(el.dock.querySelectorAll('.tool'), function (b) { b.disabled = on; });
    if (el.cameraBtn) { el.cameraBtn.disabled = on; el.cameraBtn.setAttribute('aria-busy', on ? 'true' : 'false'); }
    if (el.videoBtn) { el.videoBtn.disabled = on; el.videoBtn.setAttribute('aria-busy', on ? 'true' : 'false'); }
    Array.prototype.forEach.call(el.queue.querySelectorAll('.a-x'), function (b) { b.disabled = on; });
  }
  function localProgress(pct, doneBytes, totalBytes, fileName, fileIndex, fileCount, batchId) {
    var view = { id: batchId, from: SIDE, direction: IS_PC ? 'to-phone' : 'to-pc', status: 'uploading', percent: pct, bytesDone: doneBytes, bytesTotal: totalBytes, fileName: fileName, fileIndex: fileIndex, fileCount: fileCount, _at: Date.now() };
    live.set(batchId, view); renderDial();
  }
  function uploadItem(batchId, itemId, entry, totalBytes, bytesBefore, fileIndex, fileCount) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('PUT', API + '/api/transfers/' + encodeURIComponent(batchId) + '/items/' + encodeURIComponent(itemId));
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.responseType = 'text';
      xhr.upload.onprogress = function (ev) {
        if (!ev.lengthComputable) return;
        var done = bytesBefore + Math.min(entry.file.size, ev.loaded);
        var pct = totalBytes > 0 ? Math.floor(Math.min(1, done / totalBytes) * 100) : 100;
        localProgress(pct, done, totalBytes, entry.file.name, fileIndex, fileCount, batchId);
      };
      xhr.onload = function () {
        var body = null; try { body = JSON.parse(xhr.responseText || '{}'); } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300 && body && body.ok) resolve(body);
        else reject(makeError(body && body.error ? localizeServerMessage(body.error) : L('附件“' + entry.file.name + '”上传失败（HTTP ' + xhr.status + '）', 'Could not upload "' + entry.file.name + '" (HTTP ' + xhr.status + ')'), { status: xhr.status }));
      };
      xhr.onerror = function () { reject(makeError(L('附件“' + entry.file.name + '”上传中断：无法连接互传服务', 'Upload of "' + entry.file.name + '" was interrupted: cannot reach the transfer service'), { network: true })); };
      xhr.onabort = function () { reject(makeError(L('附件“' + entry.file.name + '”上传已中止', 'Upload of "' + entry.file.name + '" was canceled'), { aborted: true })); };
      xhr.ontimeout = function () { reject(makeError(L('附件“' + entry.file.name + '”上传超时', 'Upload of "' + entry.file.name + '" timed out'), { timeout: true })); };
      try { xhr.send(entry.file); } catch (e) { var readError = L('浏览器无法读取附件“' + entry.file.name + '”：', 'This browser could not read "' + entry.file.name + '": ') + (e.message || L('未知错误')); reject(makeError(readError)); }
    });
  }
  async function sendDraft() {
    if (sending) return;
    var text = el.msg.value;
    if (!text.trim() && pending.length === 0) { toast(L('请先输入文字或添加至少一个附件。'), 'warn', 2600); el.msg.focus(); return; }
    var sig = signature();
    if (!attempt || attempt.signature !== sig) { attempt = { key: (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'tx-' + Date.now() + '-' + Math.random().toString(36).slice(2, 14)), signature: sig, batchId: null }; storeAttempt(); }
    var current = attempt; var totalFiles = pending.reduce(function (s, p) { return s + p.file.size; }, 0); var textBytes = new Blob([text]).size;
    if (totalFiles + textBytes > MAX_TOTAL) { toast(L('本次文字与附件总大小超过 2 GB 上限，请减少内容后再发送。'), 'warn', 3600); return; }
    sending = true; setSendingUI(true); clearTimeout(refreshTimer);
    try {
      var result = await apiJson('POST', '/api/transfers', { clientKey: current.key, text: text, files: pending.map(function (p) { return { name: p.file.name, size: p.file.size, type: p.file.type || '' }; }) });
      if (result.idempotent) {
        if (!Array.isArray(result.records)) throw makeError(L('服务未返回已确认的记录'));
        await afterSendSuccess(result.records, current); return;
      }
      if (!result.id || !Array.isArray(result.items)) throw makeError(L('服务返回的发送计划无效，草稿已保留'));
      current.batchId = result.id; storeAttempt();
      var hadText = text.trim().length > 0; var offset = result.items.length - pending.length;
      if (offset < 0 || result.items.length !== pending.length + offset || (hadText && offset !== 1)) throw makeError(L('待发送清单与暂存任务不一致，请刷新后重新发送，草稿已保留'));
      var totalBytes = Number(result.totalBytes) || (totalFiles + textBytes);
      var bytesBefore = 0;
      if (hadText) { var firstInfo = result.items[0]; bytesBefore += Number(firstInfo.size) || 0; }
      for (var i = 0; i < pending.length; i++) {
        var p = pending[i], info = result.items[offset + i];
        if (!info || info.done) { bytesBefore += p.file.size; continue; }
        localUpload = { id: result.id };
        localProgress(totalBytes ? Math.floor(bytesBefore / totalBytes * 100) : 0, bytesBefore, totalBytes, p.file.name, offset + i + 1, result.items.length, result.id);
        await uploadItem(result.id, info.id, p, totalBytes, bytesBefore, offset + i + 1, result.items.length);
        bytesBefore += p.file.size; localProgress(totalBytes ? Math.floor(bytesBefore / totalBytes * 100) : 100, bytesBefore, totalBytes, p.file.name, offset + i + 2 > result.items.length ? result.items.length : offset + i + 2, result.items.length, result.id);
      }
      localUpload = null;
      var commit = await apiJson('POST', '/api/transfers/' + encodeURIComponent(result.id) + '/commit', {});
      if (!commit.ok || !Array.isArray(commit.records)) throw makeError(L('服务未确认提交，草稿已保留，可安全重试'));
      await afterSendSuccess(commit.records, current);
    } catch (e) {
      localUpload = null;
      var stillSame = attempt === current;
      if (stillSame) storeAttempt();
      toast(friendly(e) + L('。', '. ') + (stillSame ? L('草稿与待发送附件已保留，可直接重试。', 'Your draft and pending attachments are still here. You can retry now.') : L('请检查草稿后重试。', 'Please check your draft and try again.')), 'error', 5200);
    } finally {
      localUpload = null; sending = false; setSendingUI(false); renderDial();
    }
  }
  async function afterSendSuccess(records, usedAttempt) {
    var count = records.length; var hasTextPart = records.some(function (r) { return r.kind === 'text' && r.from === SIDE; });
    pending.forEach(cleanupUrl); pending = []; el.msg.value = ''; autoGrow(); renderQueue();
    if (attempt === usedAttempt) attempt = null; storeAttempt(); clearPersistedDraft();
    if (records.length) selectedId = records[0].id;
    toast(LANG === 'en' ? (IS_PC ? 'Sent to phone: ' : 'Sent to PC: ') + count + (count === 1 ? ' item' : ' items') + ' saved and confirmed by the service.' : '已发送到' + (IS_PC ? '手机' : '电脑') + '：' + count + ' 项已由服务确认保存。', 'success', 2800);
    pinSentOnNextRender = true; renderGallery(); renderRecent(); renderLists();
    queueRefresh();
    if (!IS_PC) armLanSwitch(3200, true);
  }

  // ---------- Refresh, SSE, state application ----------
  function setRefreshBusy(on) {
    el.refreshBtn.disabled = on; el.refreshBtn.classList.toggle('loading', on); el.refreshBtn.setAttribute('aria-busy', on ? 'true' : 'false'); el.refreshBtn.title = on ? L('正在读取真实状态…') : L('刷新状态与记录');
  }
  function applyData(next) {
    data = next; loadError = null;
    if (!Array.isArray(data.records)) data.records = [];
    if (!Array.isArray(data.inbox)) data.inbox = [];
    if (!Array.isArray(data.sent)) data.sent = [];
    if (selectedId && !data.records.some(function (r) { return r.id === selectedId; })) selectedId = null;
    if (!selectedId && data.records.length) selectedId = data.records[0].id;
    var serverIds = new Set((data.activeTransfers || []).map(function (t) { return t.id; }));
    Array.from(live.keys()).forEach(function (id) { var cur = live.get(id); if (cur && (cur.status === 'uploading' || cur.status === 'committing') && !serverIds.has(id)) { live.delete(id); clearTimeout(expiryTimers.get(id)); expiryTimers.delete(id); } });
    (data.activeTransfers || []).forEach(handleTransfer);
    renderConnection(); renderLists(); renderGallery(); renderFooter(); renderDial();
    if (!IS_PC) armLanSwitch(1400, false);
  }
  async function refreshState(manual) {
    if (refreshInFlight) { refreshAgain = true; if (manual) manualQueued = true; return; }
    refreshInFlight = true; setRefreshBusy(true);
    try {
      var next = await apiJson('GET', '/api/state');
      if (!Array.isArray(next.records) || !Array.isArray(next.inbox) || !Array.isArray(next.sent)) throw makeError(L('服务返回的状态格式无效'));
      applyData(next);
      if (manual) toast(LANG === 'en' ? 'Status refreshed: ' + data.inbox.length + ' received, ' + data.sent.length + ' sent' + (data.activeTransfers.length ? ', ' + data.activeTransfers.length + ' in progress' : '') + '. Draft untouched.' : '已刷新真实状态：接收 ' + data.inbox.length + ' 项，发送 ' + data.sent.length + ' 条' + (data.activeTransfers.length ? '，' + data.activeTransfers.length + ' 个传输进行中' : '') + '。草稿未改动。', 'success', 2600);
    } catch (e) {
      if (!data) { loadError = e; renderLists(); renderGallery(); renderRecent(); renderFooter(); renderDial(); }
      if (manual || manualQueued) toast(L('刷新失败：', 'Refresh failed: ') + friendly(e) + L('。已显示的记录与当前草稿、待发送附件均未丢失。', '. Existing records, your draft and pending attachments are still here.'), 'error', 4400);
    } finally {
      refreshInFlight = false; setRefreshBusy(false); var queuedManual = manualQueued; manualQueued = false;
      if (refreshAgain) { refreshAgain = false; refreshState(queuedManual); }
    }
  }
  function queueRefresh() { clearTimeout(refreshTimer); refreshTimer = setTimeout(function () { refreshTimer = 0; refreshState(false); }, 55); }
  function connectEvents() {
    if (!('EventSource' in window)) { sseOpen = false; renderConnection(); return; }
    try { sse = new EventSource(API + '/api/events'); } catch (e) { sseOpen = false; renderConnection(); return; }
    sse.onopen = function () { sseOpen = true; everConnected = true; renderConnection(); refreshState(false); };
    sse.onerror = function () { sseOpen = false; renderConnection(); };
    sse.onmessage = function (event) {
      var msg; try { msg = JSON.parse(event.data); } catch (e) { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'transfer' && msg.transfer) handleTransfer(msg.transfer);
      else if (msg.type === 'update') queueRefresh();
    };
  }

  // ---------- Wire real controls ----------
  function wire() {
    renderClock(); setInterval(renderClock, 1000);
    window.addEventListener('resize', function () { if (!IS_PC) { autoGrow(); updateQueueOverflow(); } });
    renderConnection(); renderGallery(); renderDial(); renderFooter();
    el.refreshBtn.addEventListener('click', function () { refreshState(true); });
    el.filterImagesBtn.addEventListener('click', function () { applyFilter(filter === 'images' ? 'all' : 'images'); });
    el.filterAllBtn.addEventListener('click', function () { applyFilter('all'); });
    el.recentBtn.addEventListener('click', function () { var r = data && data.records[0]; if (r) { selectForDisplay(r.id); openPreview(r); } });
    if (el.prevBtn) el.prevBtn.addEventListener('click', function () { selectBy(-1); });
    if (el.nextBtn) el.nextBtn.addEventListener('click', function () { selectBy(1); });
        el.msg.addEventListener('input', function () { autoGrow(); persistTextLocal(); invalidateAttempt(); scheduleDraftPersist(); });
    el.msg.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); sendDraft(); } });
    el.sendBtn.type = 'button'; el.sendBtn.addEventListener('click', sendDraft);
    Array.prototype.forEach.call(el.dock.querySelectorAll('.tool'), function (b) { b.type = 'button'; b.addEventListener('click', function () { onPick(b.dataset.kind); }); });
    el.filePicker.addEventListener('change', function () { var chosen = Array.prototype.slice.call(el.filePicker.files || []); el.filePicker.value = ''; if (chosen.length) addFiles(chosen, el.filePicker.accept); });
    if (el.cameraBtn && el.cameraPicker) { el.cameraBtn.type = 'button'; el.cameraBtn.addEventListener('click', openCamera); el.cameraPicker.addEventListener('change', onCameraCapture); }
    if (el.videoBtn && el.videoPicker) { el.videoBtn.type = 'button'; el.videoBtn.addEventListener('click', openVideo); el.videoPicker.addEventListener('change', onVideoCapture); }
    document.addEventListener('dragenter', function (e) { if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') < 0) return; e.preventDefault(); dragDepth++; el.dock.classList.add('drag-over'); });
    document.addEventListener('dragover', function (e) { if (!e.dataTransfer) return; if (Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0 || e.dataTransfer.items && e.dataTransfer.items.length) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    document.addEventListener('dragleave', function (e) { if (!el.dock.classList.contains('drag-over')) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth || e.clientX <= 0 || e.clientY <= 0) { dragDepth = 0; el.dock.classList.remove('drag-over'); } });
    document.addEventListener('drop', function (e) {
      dragDepth = 0; el.dock.classList.remove('drag-over');
      if (!e.dataTransfer) return;
      var files = [], dirs = [];
      if (e.dataTransfer.items && e.dataTransfer.items.length) {
        Array.prototype.forEach.call(e.dataTransfer.items, function (it) { if (it.kind !== 'file') return; var entry = null; try { entry = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null; } catch (err) {} if (entry && entry.isDirectory) { dirs.push(entry.name); return; } var f = it.getAsFile ? it.getAsFile() : null; if (f) files.push(f); });
      } else { files = Array.prototype.slice.call(e.dataTransfer.files || []); }
      if (!files.length && !dirs.length) { var hasText = Array.prototype.indexOf.call(e.dataTransfer.types || [], 'text/plain') >= 0; if (hasText || !sending) { e.preventDefault(); toast(hasText ? L('暂不支持拖入文字片段，请把文字粘贴到输入框；文件可直接拖入。') : L('没有读取到可发送的文件，请重新选择文件。'), 'warn', 3600); } return; }
      e.preventDefault();
      if (sending) { toast(L('正在发送，暂时不能更改附件；当前传输结束后再添加。'), 'warn', 3000); return; }
      if (dirs.length && !files.length) { toast(LANG === 'en' ? 'Dropping folders is not supported ("' + dirs[0] + '"). Open the folder and choose its files instead.' : '暂不支持直接拖入文件夹“' + dirs[0] + '”。请打开文件夹后选择其中的文件。', 'warn', 4000); return; }
      if (dirs.length) toast(LANG === 'en' ? 'Ignored folder "' + dirs[0] + '"; only dropped files were added.' : '已忽略文件夹“' + dirs[0] + '”，仅添加拖入的文件。', 'warn', 3200);
      addFiles(files);
    });
    window.addEventListener('dragover', function (e) { if (e.dataTransfer && e.dataTransfer.types && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) e.preventDefault(); });
    window.addEventListener('online', function () { renderConnection(); queueRefresh(); }); window.addEventListener('offline', renderConnection);
    el.modalClose.addEventListener('click', closeModal);
    el.modalBackdrop.addEventListener('mousedown', function (e) { if (e.target === el.modalBackdrop) closeModal(); });
    el.modalBackdrop.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return; var focusables = Array.prototype.slice.call(el.modalBackdrop.querySelectorAll('button:not([disabled]),a[href]')).filter(function (n) { return n.offsetParent !== null; }); if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || !el.modalBackdrop.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    if (IS_PC) {
      el.menuBtn.type = 'button'; el.menuBtn.setAttribute('aria-haspopup', 'menu'); el.menuBtn.setAttribute('aria-expanded', 'false'); el.menuBtn.title = L('操作菜单');
      el.menuBtn.addEventListener('click', function () { if (menuOpen) closeMenu(false); else openMenu(); });
      el.menuRefresh.addEventListener('click', function () { closeMenu(true); refreshState(true); });
      el.langBtn.addEventListener('click', function () { closeMenu(false); var target = new URL(location.href); target.searchParams.set('lang', LANG === 'zh' ? 'en' : 'zh'); location.assign(target.href); });
      el.menuLocator.addEventListener('click', function () { closeMenu(false); openLocatorSettings(); });
      el.menuOpenFolder.addEventListener('click', function () { var b = el.menuOpenFolder; closeMenu(true); openInbox(b); });
      el.menuInfo.addEventListener('click', function () { closeMenu(false); openInfoModal(); });
      document.addEventListener('mousedown', function (e) { if (menuOpen && !el.deskMenu.contains(e.target) && !el.menuBtn.contains(e.target)) closeMenu(false); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { if (modalOpen) { e.preventDefault(); closeModal(); } else if (menuOpen) { e.preventDefault(); closeMenu(true); } return; }
        if (menuOpen && ['ArrowDown','ArrowUp','Home','End'].indexOf(e.key) >= 0) {
          var items = Array.prototype.slice.call(el.deskMenu.querySelectorAll('button:not([disabled])')); if (!items.length) return; e.preventDefault(); var i = items.indexOf(document.activeElement);
          if (e.key === 'Home') i = 0; else if (e.key === 'End') i = items.length - 1; else if (e.key === 'ArrowDown') i = (i + 1 + items.length) % items.length; else i = (i - 1 + items.length) % items.length; items[i].focus();
        }
      });
    } else {
      el.menuBtn.type = 'button'; el.menuBtn.title = L('查看记录区域'); el.menuBtn.addEventListener('click', function () { var target = el.inboxSection || el.inboxList; if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modalOpen) { e.preventDefault(); closeModal(); } });
    }
  }
  // ---------- 手机底部广告位：默认零占位；先预留固定尺寸再加载；投放代码隔离在无同源权限的沙箱iframe ----------
  var adSlots = {};
  function adText(v) { return typeof v === 'string' ? v.trim() : ''; }
  function safeAdSrc(v) {
    var raw = adText(v); if (!raw) return '';
    try { var u = new URL(raw, location.href); return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : ''; } catch (e) { return ''; }
  }
  function responsiveAdDocument(source) {
    // 投放片段常省略viewport；sandbox srcdoc在移动WebKit/DevTools缩放上下文会按默认宽排版，故统一补响应式viewport。已有声明的完整创意不重复注入。
    if (/<meta\b[^>]*name\s*=\s*['"]?viewport/i.test(source)) return source;
    var meta = '<meta name="viewport" content="width=device-width,initial-scale=1">';
    if (/<head\b[^>]*>/i.test(source)) return source.replace(/<head\b[^>]*>/i, function (m) { return m + meta; });
    if (/<html\b[^>]*>/i.test(source)) return source.replace(/<html\b[^>]*>/i, function (m) { return m + '<head>' + meta + '</head>'; });
    return '<!doctype html><html><head><meta charset="utf-8">' + meta + '</head><body style="margin:0">' + source + '</body></html>';
  }
  function adSize(cfg) {
    var h = cfg.height;
    if (typeof h === 'number' && isFinite(h) && h >= 24 && h <= 600) return { height: h + 'px' };
    if (typeof h === 'string') { var hm = /^(\d+(?:\.\d+)?)(px|vw|vh|rem)$/.exec(h.trim()); if (hm && Number(hm[1]) >= 24 && Number(hm[1]) <= 600) return { height: Number(hm[1]) + hm[2] }; }
    var ar = cfg.aspectRatio;
    if (typeof ar === 'number' && isFinite(ar) && ar > 0 && ar <= 10) return { aspectRatio: String(ar) };
    if (typeof ar === 'string') { var rm = /^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?$/.exec(ar.trim()); if (rm && Number(rm[1]) > 0 && (!rm[2] || Number(rm[2]) > 0)) return { aspectRatio: ar.trim() }; }
    return { height: '96px' };
  }
  function clearAdSlot(name) {
    var key = name || 'bottom', state = adSlots[key];
    if (state) { state.disposed = true; clearTimeout(state.timer); delete adSlots[key]; }
    if (key !== 'bottom') return false;
    var slot = $('bottomAdSlot'); if (!slot) return false;
    slot.hidden = true; slot.className = 'ad-slot'; slot.removeAttribute('style'); slot.textContent = '';
    return true;
  }
  function mountBottomAd(cfg) {
    var slot = $('bottomAdSlot'); if (!slot) return false;
    clearAdSlot('bottom');
    if (!cfg || cfg.enabled !== true) return false;
    var demo = cfg.demo === true;
    var creative = demo ? '' : (adText(cfg.html) || adText(cfg.srcdoc)), src = demo || creative ? '' : safeAdSrc(cfg.src);
    if (!demo && !creative && !src) return false;
    var size = adSize(cfg);
    // 先定尺寸并显示容器，再装载内容；外部素材的加载、图片解码、字体替换只在iframe内发生，不推动外层页面。
    if (size.height) slot.style.height = size.height; else slot.style.aspectRatio = size.aspectRatio;
    var tag = document.createElement('span'); tag.className = 'ad-slot-label'; tag.textContent = L('广告'); tag.setAttribute('aria-hidden', 'true');
    if (demo) {
      // 仅供本地预览的内置静态卡片：完全由可信DOM节点生成，不读配置里的HTML、不建iframe、不联网。真实素材仍走下方沙箱。
      var card = document.createElement('div'); card.className = 'ad-demo';
      var mark = document.createElement('span'); mark.className = 'ad-demo-mark'; mark.textContent = L('示'); mark.setAttribute('aria-hidden', 'true');
      var copy = document.createElement('div'); copy.className = 'ad-demo-copy';
      var title = document.createElement('b'); title.textContent = L('广告位预览');
      var note = document.createElement('small'); note.textContent = L('互传 · 本地演示素材');
      copy.appendChild(title); copy.appendChild(note); card.appendChild(mark); card.appendChild(copy);
      slot.hidden = false; slot.appendChild(tag); slot.appendChild(card); slot.classList.add('is-ready');
      adSlots.bottom = { slot: slot, frame: null, disposed: false, ready: true, timer: 0, size: size, mode: 'demo' };
      return true;
    }
    slot.classList.add('is-loading'); slot.hidden = false;
    var frame = document.createElement('iframe');
    frame.title = L('广告内容');
    // 不给allow-same-origin：srcdoc/外部HTML运行在不透明源，拿不到互传页面的DOM、令牌、记录、脚本变量或剪贴板。
    frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    var state = { slot: slot, frame: frame, disposed: false, ready: false, timer: 0, size: size, mode: src ? 'src' : 'inline' };
    adSlots.bottom = state;
    frame.addEventListener('load', function () { if (state.disposed || adSlots.bottom !== state) return; clearTimeout(state.timer); state.ready = true; slot.classList.remove('is-loading'); slot.classList.add('is-ready'); });
    frame.addEventListener('error', function () { if (!state.disposed) clearAdSlot('bottom'); });
    if (creative) frame.srcdoc = responsiveAdDocument(creative); else frame.src = src;
    slot.appendChild(tag); slot.appendChild(frame);
    var timeout = Number(cfg.timeoutMs); if (!isFinite(timeout) || timeout < 1000 || timeout > 30000) timeout = 15000;
    state.timer = setTimeout(function () { if (!state.disposed && !state.ready) clearAdSlot('bottom'); }, timeout);
    return true;
  }
  function guardTouchOverscroll() {
    // 真实iPhone Safari仅靠overscroll-behavior仍会拉伸内部滚动区而露出浏览器底色。只拦截已抵达顶/底后继续向外的单指拖动；不锁死页面，也不拦截反向滚动、点按、输入或独立弹窗。
    if (IS_PC || !window.matchMedia || !window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
    var scroller = document.querySelector('.screen');
    if (!scroller) return;
    var lastY = null, tracking = false, maxScroll = 0;
    function resetTouch(e) {
      tracking = !!(e.touches && e.touches.length === 1);
      lastY = tracking ? e.touches[0].clientY : null;
      // 一次手势开始前只量一次可滚动范围；touchmove 中不再读取 scrollHeight/clientHeight，避免每帧强制布局。
      if (tracking) maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    }
    scroller.addEventListener('touchstart', resetTouch, { passive: true });
    scroller.addEventListener('touchmove', function (e) {
      if (!tracking || !e.touches || e.touches.length !== 1) return;
      var y = e.touches[0].clientY;
      if (lastY === null) { lastY = y; return; }
      var dy = y - lastY; lastY = y;
      if (!dy || !e.cancelable) return;
      // dy>0：手指向下；dy<0：手指向上。只阻止边界外的继续拉伸，边界内同一手势正常滚动。
      if ((dy > 0 && scroller.scrollTop <= 0) || (dy < 0 && scroller.scrollTop >= maxScroll - 0.5)) e.preventDefault();
    }, { passive: false });
    scroller.addEventListener('touchend', resetTouch, { passive: true });
    scroller.addEventListener('touchcancel', resetTouch, { passive: true });
  }
  function initAdSlots() {
    if (IS_PC) return;
    window.HuChuanAds = {
      mount: function (name, cfg) { return name === 'bottom' ? mountBottomAd(cfg || {}) : false; },
      clear: function (name) { return clearAdSlot(name || 'bottom'); },
      state: function (name) { var s = adSlots[name || 'bottom']; return s ? { ready: s.ready, size: s.size, mode: s.mode } : null; }
    };
    mountBottomAd(window.HUCHUAN_ADS && window.HUCHUAN_ADS.bottom);
    window.addEventListener('huchuan:ads', function () { mountBottomAd(window.HUCHUAN_ADS && window.HUCHUAN_ADS.bottom); });
  }

  async function init() {
    localizeDocument();
    guardTouchOverscroll();
    initAdSlots();
    if (!IS_PC) { var secs = document.querySelectorAll('.list-card'); if (secs.length) { secs[0].id = secs[0].id || 'inboxSection'; if (secs.length > 1) secs[1].id = secs[1].id || 'sentSection'; } el.menuBtn.removeAttribute('aria-haspopup'); }
    el.filterImagesBtn.type = 'button'; el.filterAllBtn.type = 'button'; el.filterImagesBtn.setAttribute('aria-pressed', 'false'); el.filterAllBtn.setAttribute('aria-pressed', 'true'); el.filterImagesBtn.title = L('仅看图片（再点一次恢复全部）'); el.filterAllBtn.title = L('显示全部记录');
    el.refreshBtn.type = 'button'; el.recentBtn.type = 'button';
    if (el.coverArt) { el.prevBtn.type = 'button'; el.nextBtn.type = 'button'; el.coverArt.hidden = true; el.coverImg.hidden = true; el.coverImg.alt = ''; }
    el.sendBtn.type = 'button'; el.msg.value = el.msg.value || '';
    el.inboxSection = el.inboxSection || document.getElementById('inboxSection');
    setRefreshBusy(false);
    wire();
    await loadDraft(); autoGrow();
    renderDial(); renderQueue(); renderGallery(); renderRecent();
    connectEvents();
    refreshState(false);
    if (!IS_PC) {
      window.addEventListener('online', function () { armLanSwitch(350, true); });
      window.addEventListener('offline', function () { if (lanSwitchTimer) { clearTimeout(lanSwitchTimer); lanSwitchTimer = 0; } });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) armLanSwitch(350, true); });
    }
    window.addEventListener('beforeunload', function () { if (!draftTimer) return; clearTimeout(draftTimer); /* localStorage is already synchronous; IDB writes are queued immediately on file changes. */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
