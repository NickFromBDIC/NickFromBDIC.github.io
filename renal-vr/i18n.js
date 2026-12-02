// Chinese is the original UI language. Patient identifiers, millimetres and CT values are language independent.
import {importEnglish} from "./import-text.js";
const english = {
    ...importEnglish,
    "病例影像经裁剪和分割，源自 Nicholas Heller 等人的 KiTS23 数据集。":"Case volumes are cropped and segmented derivatives of the KiTS23 dataset by Nicholas Heller and colleagues.",
    "Yuan Liang 的个人主页":"Yuan Liang’s website", "在新标签页打开":"Opens in a new tab",
    "肾脏 VR 阅片台":"Renal VR Workstation", "患侧肾脏与肿瘤":"Affected kidney and tumor",
    "进入 VR":"Enter headset VR", "鼠键 VR 模拟器":"VR simulator", "语言":"Language", "正在检测头显":"Checking for a headset",
    "病例":"Cases", "切换病例":"Switch case", "橙色轮廓标出肿瘤所在的冠状层面。":"The orange outline marks the tumor on a coronal CT slice.",
    "数据与材质":"Data and materials",
    "肿瘤和囊肿来自 KiTS23。皮质、髓质、集合系统和可见血管为模型推定。三个瘤内色区按各病例的 HU 三分位划分。组织颜色及光泽是示意材质，局部纹理随原始 CT 衰减变化。":"Tumor and cyst labels come from KiTS23. Cortex, medulla, collecting system and visible vessels are model estimates. Tumor colors show case-specific HU tertiles. Tissue color and sheen are illustrative. Local texture varies with CT attenuation.",
    "供研究阅览，内部分割未经逐例临床复核。":"For research viewing. Internal structures have not been clinically reviewed case by case.",
    "载入病例":"Loading case", "复位视角":"Reset view", "三维肾脏模型，拖动旋转，滚轮缩放":"3D kidney. Drag to rotate and scroll to zoom.",
    "按模型中心深度标定":"Calibrated at the depth of the model center", "正在载入本地体积…":"Loading local volume…",
    "拖动旋转 · 滚轮缩放":"Drag to rotate · Scroll to zoom", "缩小":"Zoom out", "放大":"Zoom in", "恢复实际尺寸":"Restore life size",
    "操作模式":"Interaction mode", "抓取 / 旋转":"Grab / rotate", "移除结构":"Remove structure", "手术刀":"Scalpel", "撤销":"Undo",
    "作用范围":"Target", "刀深":"Cut depth", "切口宽度":"Cut width", "表面平滑度":"Surface smoothing",
    "表面显示":"Surface", "分区色":"Label colors", "组织材质":"Tissue material", "纹理强度":"Texture intensity",
    "剖切平面":"Section plane", "切开模型":"Clip model", "瘤心至肾门":"Tumor to hilum", "冠状":"Coronal", "矢状":"Sagittal",
    "轴位":"Axial", "翻转保留侧":"Flip retained side", "正对剖面":"Face plane", "位置":"Offset", "方位":"Azimuth", "倾角":"Tilt",
    "原始 CT 剖面":"Source CT section", "当前剖面的原始 CT，点按读取原始 HU":"Source CT for this plane. Click to read native HU.",
    "移至剖面读取 HU":"Point at the section to read HU", "分区着色":"Label overlay", "CT 窗":"CT window",
    "软组织　−50 至 250 HU":"Soft tissue  −50 to 250 HU", "血管　−100 至 450 HU":"Vascular  −100 to 450 HU",
    "结构图层":"Anatomical layers", "原始体积 / mL":"Source volume / mL", "全部":"All", "肾内部":"Internal", "血管":"Vessels", "肿瘤":"Tumor",
    "点选可见结构以移除整个图层":"Click visible tissue to hide its layer", "按住拖划切口 · 刀深按原始毫米计算":"Drag to cut · Depth in native millimetres",
    "拖动放置剖面":"Drag to place the section plane", "左肾":"Left kidney", "右肾":"Right kidney", "载入时重试":"Retry on selection",
    "正在载入 {id}…":"Loading {id}…", "载入失败　{error}":"Load failed · {error}", "可重新选择病例再试":"Select the case again to retry",
    "全部可见结构":"All visible structures", "已移除 {name}":"Hidden · {name}", "已撤销上一次切口":"Last cut undone", "已恢复图层选择":"Layer selection restored",
    "已切开 {ml} mL，可撤销":"Removed {ml} mL · Undo available", "这次划动未切到所选组织":"This stroke missed the selected tissue",
    "裁剪视野外":"Outside cropped CT", "周围组织":"Surrounding tissue", "观察侧":"View from",
    "头显已就绪":"Headset ready", "桌面模式 · 连接 WebXR 头显可进入 VR":"Desktop mode · Connect a WebXR headset for headset VR",
    "桌面模式 · 检查头显连接":"Desktop mode · Check the headset connection", "桌面模式 · 头显需通过 HTTPS 访问":"Desktop mode · Headset VR requires HTTPS",
    "已返回桌面视图":"Returned to the workstation", "无法进入 VR　{error}":"Could not enter VR · {error}", "载入中":"Loading",
    "操作":"Tools", "图层":"Layers", "剖面":"Section", "切换后可回到本次会话中的切口。":"Cuts are retained when you switch cases in this session.",
    "切开":"Clip", "翻面":"Flip side", "手持切面":"Handheld plane", "瘤心":"Tumor to hilum", "灰度 / 着色":"Gray / labels", "切换 CT 窗":"CT window",
    "抓取":"Grab", "实际尺寸 1:1":"Life size 1:1", "重新居中":"Recenter", "平滑":"Smoothing", "纹理":"Texture", "切口宽":"Cut width",
    "全部可见":"All visible", "持刀":"Blade hand", "右手":"Right hand", "左手":"Left hand", "退出 VR":"Exit VR",
    "持刀手捏住划动，另一只手可扶住模型。":"Pinch and drag to cut. The other hand can steady the model.",
    "指向结构后捏合，或按手柄扳机。":"Point at tissue, then pinch or press the trigger.",
    "单手移动或转腕旋转，双手拉开缩放。":"Move or twist one hand to pose. Spread both hands to scale.",
    "病例体数据长度不匹配":"Case volume length mismatch", "病例体数据校验失败":"Case volume integrity check failed",
    "此 GPU 的三维纹理容量不足以载入本例":"This case exceeds the GPU's 3D texture limit", "此设备需要启用 WebGL 2":"Enable WebGL 2 on this device",
    "表面平滑暂不可用，当前显示原始体素边界":"Smoothing unavailable. Showing native voxel boundaries.",
    "体渲染着色器加载失败。":"Volume shader failed to load.",
    "启动模拟器时发生错误　{error}":"Could not start the simulator · {error}",
    "本地模拟器组件载入失败":"Could not load the bundled simulator runtime",
    "模拟器":"Simulator", "输入设备":"Input device", "手柄":"Controllers", "手部追踪":"Tracked hands", "操控手":"Active hand",
    "锁定按压":"Latch grip", "单眼":"Mono", "双眼":"Stereo", "显示模式":"View mode", "键位":"Controls", "返回阅片台":"Exit to workstation",
    "移动鼠标瞄准，左键按住抓取、捏合或切割。":"Point with the mouse. Hold the left button to grab, pinch or cut.",
    "右键拖动环视，WASD 移动视点，Q / E 降低或升高。":"Right-drag to look. WASD moves the viewer. Q / E lowers or raises it.",
    "1 / 2 切换左右手，滚轮前后移动当前手，Z / X 转腕。":"1 / 2 selects the left or right hand. Scroll to move the hand in depth. Z / X rolls the wrist.",
    "F 锁定或松开当前手。锁定一手后换手抓住模型，两手拉开或靠近即可缩放。":"F latches or releases the active hand. Latch one hand on the model, switch hands and drag with the other to scale.",
    "R 将模型和面板移至面前，Esc 返回阅片台。":"R brings the model and panel in front of you. Esc returns to the workstation.",
    "松开":"Released", "按住":"Pressed", "已锁定":"Latched", "指向":"Aim", "空处":"Empty", "视点":"View",
    "左":"L","右":"R","前":"A","后":"P","上":"S","下":"I",
};

const preference = "kits23_renal_vr_language";
function initialLanguage() {
    const query = new URLSearchParams(location.search).get("lang");
    let cookie,local;
    try { cookie = document.cookie.split("; ").find(item=>item.startsWith(preference+"="))?.split("=")[1]; } catch {}
    try { local = localStorage.getItem(preference); } catch {}
    return [query, cookie, local].find(v=>v==="en"||v==="zh") || "en";
}
export let language = initialLanguage();
export function t(key, values={}) {
    const message = language==="en"&&Object.hasOwn(english,key)?english[key]:key;
    return message.replace(/\{(\w+)\}/g, (original, name)=>values[name] ?? original);
}
export const otherLanguage = ()=>language==="en" ? "中文" : "English";
export const sideName = side=>t(side==="left"?"左肾":"右肾");
export function layerName(layer, meta) {
    if (!layer) return t("周围组织");
    if (language==="zh") return layer.name;
    const [low, high] = meta.thresholds;
    if (layer.id===6) return "Tumor · low HU ≤ "+low;
    if (layer.id===7) return "Tumor · mid HU "+(Math.floor(low)+1)+"–"+Math.floor(high);
    if (layer.id===8) return "Tumor · high HU > "+high;
    return layer.english;
}

// Keep references to the original static nodes. Controls, focus and dynamic case data survive a language change.
const labels = [];
const englishKeys=new Map(Object.entries(english).map(([key,value])=>[value,key]));
const staticKey=value=>Object.hasOwn(english,value)?value:englishKeys.get(value);
export function registerLabels(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node=walk.nextNode(); node; node=walk.nextNode()) {
        const value=node.data.trim(),key=staticKey(value);
        if (key) {
            const before=node.data.slice(0,node.data.indexOf(value)), after=node.data.slice(before.length+value.length);
            labels.push(()=>{node.data=before+t(key)+after;});
        }
    }
    for (const el of root.querySelectorAll("[aria-label],[title]")) for (const attr of ["aria-label","title"]) {
        const key=staticKey(el.getAttribute(attr));
        if (key) labels.push(()=>el.setAttribute(attr,t(key)));
    }
}
export function applyLanguage(value, remember=false) {
    language=value==="en"?"en":"zh";
    if (remember) {
        try { localStorage.setItem(preference,language); } catch {}
        try { document.cookie=preference+"="+language+"; Path=/; Max-Age=31536000; SameSite=Lax"; } catch {}
        const url=new URL(location.href);
        if(url.searchParams.has("lang")) {url.searchParams.set("lang",language);history.replaceState(null,"",url);}
    }
    document.documentElement.lang=language==="en"?"en":"zh-CN";
    document.title=t("肾脏 VR 阅片台")+" · KiTS23";
    labels.forEach(render=>render());
    document.querySelectorAll("[data-language]").forEach(select=>select.value=language);
}
