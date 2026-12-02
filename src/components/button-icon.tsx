import type { SVGProps, ReactNode } from "react";

export type ButtonIconKind="download"|"upload"|"cabinet"|"arrow-left"|"layers"|"star"|"eye"|"reset"|"sort"|"add"|"save"|"edit"|"delete"|"close"|"search"|"filter"|"up"|"down"|"check"|"login"|"logout"|"settings"|"link"|"back"|"menu"|"bold"|"italic"|"underline"|"bullet-list"|"quote"|"comment"|"copy"|"clock"|"inbox"|"user-add"|"shield"|"eye-off"|"default";
const paths:Record<ButtonIconKind,ReactNode>={
 download:<path d="M12 3v13m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>,
 upload:<><path d="M12 16V3m-5 5 5-5 5 5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></>,
 cabinet:<><path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z"/><path d="m3 8 9 5 9-5M12 13v8M8 5l9 5"/></>,
 "arrow-left":<path d="M19 12H5m7-7-7 7 7 7"/>,
 layers:<><path d="m12 3 10 5-10 5L2 8l10-5Z"/><path d="m2 12 10 5 10-5M2 16l10 5 10-5"/></>,
 star:<path d="m12 3 2.78 5.63L21 9.54l-4.5 4.39 1.06 6.2L12 17.2l-5.56 2.93 1.06-6.2L3 9.54l6.22-.91L12 3Z"/>,
 eye:<><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
 reset:<><path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/></>,
 sort:<path d="m7 3-3 3m3-3 3 3M7 3v18m10 0-3-3m3 3 3-3M17 3v18"/>,
 add:<path d="M12 5v14M5 12h14"/>,
 save:<><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M7 3v6h10V3M7 21v-9h10v9"/></>,
 edit:<><path d="M12 20h9"/><path d="m16 4 4 4-11 11-5 1 1-5L16 4Z"/></>,
 delete:<><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/><path d="M10 10v7M14 10v7"/></>,
 close:<path d="M18 6 6 18M6 6l12 12"/>,
 search:<><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
 filter:<><path d="M4 7h16M7 12h10M10 17h4"/></>,
 up:<path d="m6 15 6-6 6 6"/>,
 down:<path d="m6 9 6 6 6-6"/>,
 check:<path d="m5 12 4 4L19 6"/>,
 login:<><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
 logout:<><path d="m9 17-5-5 5-5M4 12h12"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
 settings:<><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/></>,
 link:<><path d="M10 13a5 5 0 0 0 7 .3l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7-.3l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></>,
 back:<path d="m15 18-6-6 6-6"/>,
 menu:<path d="M4 6h16M4 12h16M4 18h16"/>,
 bold:<path d="M6 4h8a4 4 0 0 1 0 8H6m0-8v16h9a4 4 0 0 0 0-8H6"/>,
 italic:<path d="M19 4h-9m4 0-4 16m4 0H5"/>,
 underline:<><path d="M6 4v7a6 6 0 0 0 12 0V4M4 21h16"/></>,
 "bullet-list":<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>,
 quote:<path d="M3 21c3 0 7-3 7-9V5H3v7h4c0 4-2 6-4 7m11 2c3 0 7-3 7-9V5h-7v7h4c0 4-2 6-4 7"/>,
 comment:<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>,
 copy:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
 clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
 inbox:<path d="M4 12l3-6h10l3 6v6H4v-6Zm0 0h5l1 2h4l1-2h5"/>,
 "user-add":<><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m4-14v6m-3-3h6"/></>,
 shield:<path d="m12 2 8 4v5c0 5-3.4 8.5-8 11-4.6-2.5-8-6-8-11V6l8-4Zm-3 10 2 2 4-4"/>,
 "eye-off":<><path d="m3 3 18 18M9 6.5c1-.3 2-.5 3-.5 6 0 10 6 10 6s-1.2 1.8-3.3 3.5M6 8.4A18 18 0 0 0 2 12s4 6 10 6c1.3 0 2.5-.3 3.6-.7"/></>,
 default:<circle cx="12" cy="12" r="7"/>
};
export function ButtonIcon({kind="default",...props}:{kind?:ButtonIconKind}&SVGProps<SVGSVGElement>){
 return <svg aria-hidden="true" focusable="false" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{verticalAlign:"-0.17em",flexShrink:0,marginInlineStart:"0.35em",...props.style}} {...props}>{paths[kind]}</svg>;
}
