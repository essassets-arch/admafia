import{r as o,j as e}from"./vendor-react-CxL5iAmU.js";import{b as u}from"./index-D64Glfgl.js";import{S as V}from"./SmartTabulator-CVZsGr-E.js";import{u as oe}from"./AdminThemeToggle-BbOZA8Gt.js";import{J as se,k as de,G as J,Y as ce,T as le,au as K,a2 as pe,r as me,x as ue,aM as xe,X as ge}from"./vendor-icons-Bbq_UTm6.js";import"./vendor-swal-0Z_61IYw.js";import"./urlSecurity-B8Byg0OD.js";function Ne(){var D,P,I,R,$,E,M,U,B,L,F,O,W;const{isDark:y}=oe({syncDocument:!1}),[b,Q]=o.useState([]),[v,X]=o.useState([]),[be,Y]=o.useState(null),[he,k]=o.useState(!0),[p,j]=o.useState("countries"),[w,H]=o.useState(""),[h,N]=o.useState(null),[Z,x]=o.useState(!1),[m,C]=o.useState(null),[r,i]=o.useState({country_code:"",country_name:"",currency_code:"",currency_symbol:"",currency_position:"before",decimal_precision:0,daily_min_budget:10,monthly_budget:300,min_wallet_topup:10,tax_name:"VAT",tax_rate:5,payment_gateway:"razorpay",phone_code:"+1",flag_emoji:"🌐",is_active:!0}),[f,g]=o.useState("94.200.0.1"),[n,S]=o.useState(null),[z,A]=o.useState(!1),_=async()=>{try{k(!0);const a=await fetch("/api/superadmin/country-pricing",{headers:{"Content-Type":"application/json",Authorization:`Bearer ${u.getToken()}`}});if(a.ok){const d=await a.json();Q(d.countries||[])}const t=await fetch("/api/superadmin/country-pricing/analytics",{headers:{Authorization:`Bearer ${u.getToken()}`}});if(t.ok){const d=await t.json();Y(d)}const s=await fetch("/api/superadmin/country-pricing/audit-logs",{headers:{Authorization:`Bearer ${u.getToken()}`}});if(s.ok){const d=await s.json();X(d.logs||[])}}catch(a){console.error("[CountryPricingDesk] Failed to fetch pricing data:",a),l("error","Failed to connect to backend server")}finally{k(!1)}};o.useEffect(()=>{_()},[]);const l=(a,t)=>{N({type:a,message:t}),setTimeout(()=>N(null),4e3)},ee=()=>{C(null),i({country_code:"",country_name:"",currency_code:"",currency_symbol:"",currency_position:"before",decimal_precision:2,daily_min_budget:10,monthly_budget:300,min_wallet_topup:10,tax_name:"VAT",tax_rate:0,payment_gateway:"razorpay",phone_code:"+",flag_emoji:"🌐",is_active:!0}),x(!0)},ae=a=>{C(a),i({country_code:a.country_code,country_name:a.country_name,currency_code:a.currency_code,currency_symbol:a.currency_symbol,currency_position:a.currency_position||"before",decimal_precision:a.decimal_precision!==void 0?a.decimal_precision:0,daily_min_budget:a.daily_min_budget,monthly_budget:a.monthly_budget||a.daily_min_budget*30,min_wallet_topup:a.min_wallet_topup||a.daily_min_budget,tax_name:a.tax_name||"",tax_rate:a.tax_rate!==void 0?a.tax_rate:0,payment_gateway:a.payment_gateway||"razorpay",phone_code:a.phone_code||"+",flag_emoji:a.flag_emoji||"🌐",is_active:a.is_active}),x(!0)},re=async a=>{if(a.preventDefault(),!r.country_code||!r.currency_code||!r.daily_min_budget){l("error","Please fill in country code, currency code, and daily budget");return}try{const t=!!m,s=t?`/api/superadmin/country-pricing/${m.id||m.country_code}`:"/api/superadmin/country-pricing",d=t?"PUT":"POST",c=u.getCurrentUser(),ie={...r,daily_min_budget:Number(r.daily_min_budget),monthly_budget:Number(r.daily_min_budget)*30,min_wallet_topup:Number(r.min_wallet_topup||r.daily_min_budget),tax_rate:Number(r.tax_rate||0),changed_by:(c==null?void 0:c.fullName)||(c==null?void 0:c.username)||"Super Admin"},G=await fetch(s,{method:d,headers:{"Content-Type":"application/json",Authorization:`Bearer ${u.getToken()}`},body:JSON.stringify(ie)}),q=await G.json();G.ok&&q.ok?(l("success",`Country pricing for ${r.country_name} (${r.country_code}) successfully saved.`),x(!1),_()):l("error",q.error||"Failed to save country pricing")}catch(t){l("error",t.message)}},te=async a=>{try{const t=u.getCurrentUser(),s=!a.is_active;(await fetch(`/api/superadmin/country-pricing/${a.id||a.country_code}`,{method:"PUT",headers:{"Content-Type":"application/json",Authorization:`Bearer ${u.getToken()}`},body:JSON.stringify({is_active:s,changed_by:(t==null?void 0:t.fullName)||"Super Admin"})})).ok&&(l("success",`${a.country_name} marked as ${s?"ACTIVE":"INACTIVE"}`),_())}catch(t){l("error",t.message)}},ne=async a=>{if(a.preventDefault(),!!f.trim()){A(!0),S(null);try{const s=await(await fetch(`/api/public/country-detection?test_ip=${encodeURIComponent(f.trim())}`,{headers:{"X-Forwarded-For":f.trim()}})).json();S(s)}catch(t){l("error",`Failed to test IP: ${t.message}`)}finally{A(!1)}}},T=b.filter(a=>{var s,d,c;const t=w.toLowerCase().trim();return t?((s=a.country_name)==null?void 0:s.toLowerCase().includes(t))||((d=a.country_code)==null?void 0:d.toLowerCase().includes(t))||((c=a.currency_code)==null?void 0:c.toLowerCase().includes(t)):!0});return e.jsxs("div",{className:"country-pricing-desk",children:[h&&e.jsxs("div",{className:`cp-alert-banner ${h.type}`,children:[h.type==="success"?e.jsx(se,{size:18}):e.jsx(de,{size:18}),e.jsx("span",{children:h.message})]}),e.jsxs("div",{className:"cp-kpi-grid",children:[e.jsxs("div",{className:"cp-kpi-card",children:[e.jsxs("div",{className:"cp-kpi-header",children:[e.jsx("span",{children:"Configured Countries"}),e.jsx(J,{size:18,color:"#4f46e5"})]}),e.jsxs("div",{className:"cp-kpi-value",children:[b.length," Regions"]}),e.jsxs("div",{className:"cp-kpi-sub",children:[b.filter(a=>a.is_active).length," Active · 1 Default Fallback"]})]}),e.jsxs("div",{className:"cp-kpi-card",children:[e.jsxs("div",{className:"cp-kpi-header",children:[e.jsx("span",{children:"Base Indian Rate"}),e.jsx(ce,{size:18,color:"#059669"})]}),e.jsx("div",{className:"cp-kpi-value",children:"₹550 / Day"}),e.jsx("div",{className:"cp-kpi-sub",children:"10d ₹4,999 · 1 Month ₹13,999"})]}),e.jsxs("div",{className:"cp-kpi-card",children:[e.jsxs("div",{className:"cp-kpi-header",children:[e.jsx("span",{children:"Standard Global Rate"}),e.jsx(le,{size:18,color:"#d97706"})]}),e.jsx("div",{className:"cp-kpi-value",children:"$10 / Day"}),e.jsx("div",{className:"cp-kpi-sub",children:"US, UAE (AED 10), UK (£10), SA (SAR 10)"})]}),e.jsxs("div",{className:"cp-kpi-card",children:[e.jsxs("div",{className:"cp-kpi-header",children:[e.jsx("span",{children:"Detection Engine"}),e.jsx(K,{size:18,color:"#10b981"})]}),e.jsx("div",{className:"cp-kpi-value",children:"Live (Cloudflare + GeoIP)"}),e.jsx("div",{className:"cp-kpi-sub",children:"Dual-tier offline & edge resolution"})]})]}),e.jsxs("div",{className:"cp-controls-bar",children:[e.jsxs("div",{className:"cp-tabs",children:[e.jsxs("button",{type:"button",className:`cp-tab-btn ${p==="countries"?"active":""}`,onClick:()=>j("countries"),children:[e.jsx(J,{size:15}),e.jsxs("span",{children:["Country Pricing Master (",b.length,")"]})]}),e.jsxs("button",{type:"button",className:`cp-tab-btn ${p==="test-ip"?"active":""}`,onClick:()=>j("test-ip"),children:[e.jsx(K,{size:15}),e.jsx("span",{children:"Live IP Detection Sandbox"})]}),e.jsxs("button",{type:"button",className:`cp-tab-btn ${p==="logs"?"active":""}`,onClick:()=>j("logs"),children:[e.jsx(pe,{size:15}),e.jsxs("span",{children:["Audit Trail & Rate Changes (",v.length,")"]})]})]}),p==="countries"&&e.jsxs("button",{type:"button",className:"cp-add-btn",onClick:ee,children:[e.jsx(me,{size:16}),e.jsx("span",{children:"Add Regional Rate"})]})]}),p==="countries"&&e.jsxs("div",{className:"cp-card",children:[e.jsxs("div",{className:"cp-card-header",children:[e.jsxs("div",{className:"cp-search-wrap",children:[e.jsx(ue,{size:16,color:"#94a3b8"}),e.jsx("input",{type:"text",placeholder:"Search country name, ISO code, or currency...",value:w,onChange:a=>H(a.target.value)})]}),e.jsxs("div",{className:"cp-count-pill",children:[T.length," countries matching"]})]}),e.jsx(V,{title:"Country Pricing Master",exportFilename:"sa-country-pricing",defaultPageSize:15,children:e.jsxs("table",{className:"cp-table",children:[e.jsx("thead",{children:e.jsxs("tr",{children:[e.jsx("th",{children:"Country & ISO"}),e.jsx("th",{children:"Currency"}),e.jsx("th",{children:"Daily Min Starting Rate"}),e.jsx("th",{children:"Monthly Spend (30d)"}),e.jsx("th",{children:"Min Wallet Top-Up"}),e.jsx("th",{children:"Tax Setting"}),e.jsx("th",{children:"Gateway"}),e.jsx("th",{children:"Status"}),e.jsx("th",{children:"Actions"})]})}),e.jsx("tbody",{children:T.map(a=>e.jsxs("tr",{className:a.is_active?"":"inactive-row",children:[e.jsx("td",{children:e.jsxs("div",{className:"cp-country-cell",children:[e.jsx("span",{className:"cp-flag",children:a.flag_emoji||"🌐"}),e.jsxs("div",{children:[e.jsx("strong",{children:a.country_name}),e.jsxs("div",{className:"cp-iso-code",children:[e.jsx("code",{children:a.country_code}),a.is_default&&e.jsx("span",{className:"default-pill",children:"Default"})]})]})]})}),e.jsxs("td",{children:[e.jsxs("div",{children:[e.jsx("strong",{children:a.currency_code})," (",a.currency_symbol,")"]}),e.jsxs("small",{className:"cp-muted-text",children:["Code: ",a.phone_code||"N/A"]})]}),e.jsx("td",{children:e.jsxs("div",{className:"cp-rate-tag",children:[e.jsxs("strong",{children:[a.currency_symbol,Number(a.daily_min_budget).toLocaleString()]}),e.jsx("span",{className:"unit",children:"/day"})]})}),e.jsx("td",{children:e.jsxs("div",{className:"cp-monthly-tag",children:[a.currency_symbol,Number(a.daily_min_budget*30).toLocaleString()]})}),e.jsxs("td",{children:[a.currency_symbol,Number(a.min_wallet_topup||a.daily_min_budget).toLocaleString()]}),e.jsx("td",{children:e.jsxs("div",{className:"cp-tax-pill",children:[a.tax_name||"Tax",": ",a.tax_rate,"%"]})}),e.jsx("td",{children:e.jsx("code",{className:"cp-gateway-code",children:a.payment_gateway||"razorpay"})}),e.jsx("td",{children:e.jsx("button",{type:"button",onClick:()=>te(a),className:`cp-status-pill ${a.is_active?"active":"inactive"}`,title:"Click to toggle status",children:a.is_active?"Active ✓":"Inactive ✕"})}),e.jsx("td",{children:e.jsx("div",{className:"cp-action-row",children:e.jsxs("button",{type:"button",className:"cp-edit-btn",onClick:()=>ae(a),title:"Edit Pricing & Settings",children:[e.jsx(xe,{size:14}),e.jsx("span",{children:"Edit"})]})})})]},a.country_code))})]})})]}),p==="test-ip"&&e.jsx("div",{className:"cp-card",children:e.jsxs("div",{style:{padding:"24px"},children:[e.jsx("h3",{style:{fontSize:"1.2rem",marginBottom:"8px",color:"var(--adm-text-primary, #0f172a)"},children:"Test Visitor IP Country Detection"}),e.jsx("p",{style:{color:"var(--adm-text-muted, #64748b)",fontSize:"0.9rem",marginBottom:"20px"},children:"Simulate an incoming visitor request with any public IP address to verify how Cloudflare headers and offline MaxMind GeoIP resolve their country, currency, and daily rate."}),e.jsxs("form",{onSubmit:ne,style:{display:"flex",gap:"12px",flexWrap:"wrap",maxWidth:"640px",marginBottom:"24px"},children:[e.jsx("input",{type:"text",placeholder:"Enter test IP address (e.g. 94.200.0.1 or 8.8.8.8)",value:f,onChange:a=>g(a.target.value),style:{flex:1,minWidth:"min(220px, 100%)",padding:"10px 14px",borderRadius:"8px",border:"1px solid var(--adm-border-strong, #cbd5e1)",background:"var(--adm-bg-input, #ffffff)",color:"var(--adm-text-primary, #0f172a)",fontFamily:"monospace"}}),e.jsx("button",{type:"submit",disabled:z,style:{background:"#4f46e5",color:"#ffffff",padding:"10px 20px",borderRadius:"8px",fontWeight:700,border:"none",cursor:"pointer"},children:z?"Detecting...":"Resolve IP Country"})]}),e.jsxs("div",{style:{display:"flex",gap:"10px",marginBottom:"24px",flexWrap:"wrap"},children:[e.jsx("button",{type:"button",onClick:()=>g("122.161.0.1"),className:"cp-preset-ip-btn",children:"🇮🇳 India (122.161.0.1)"}),e.jsx("button",{type:"button",onClick:()=>g("94.200.0.1"),className:"cp-preset-ip-btn",children:"🇦🇪 UAE (94.200.0.1)"}),e.jsx("button",{type:"button",onClick:()=>g("8.8.8.8"),className:"cp-preset-ip-btn",children:"🇺🇸 USA (8.8.8.8)"}),e.jsx("button",{type:"button",onClick:()=>g("81.130.0.1"),className:"cp-preset-ip-btn",children:"🇬🇧 UK (81.130.0.1)"}),e.jsx("button",{type:"button",onClick:()=>g("212.118.128.1"),className:"cp-preset-ip-btn",children:"🇸🇦 Saudi Arabia (212.118.128.1)"})]}),n&&e.jsxs("div",{className:"cp-test-result-box",children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"12px",marginBottom:"16px"},children:[e.jsx("span",{style:{fontSize:"2.5rem"},children:((D=n.country)==null?void 0:D.flag_emoji)||"🌐"}),e.jsxs("div",{children:[e.jsxs("h4",{style:{fontSize:"1.3rem",margin:0,color:"var(--adm-text-primary, #0f172a)"},children:[(P=n.country)==null?void 0:P.country_name," (",(I=n.country)==null?void 0:I.country_code,")"]}),e.jsxs("span",{style:{color:y?"#34d399":"#059669",fontWeight:700,fontSize:"0.95rem"},children:["Daily Starting Budget: ",(R=n.country)==null?void 0:R.currency_symbol,($=n.country)==null?void 0:$.daily_min_budget,"/Day (",(E=n.country)==null?void 0:E.currency_code,")"]})]})]}),e.jsxs("div",{className:"cp-test-details-grid",children:[e.jsxs("div",{children:[e.jsx("small",{children:"Tested IP"}),e.jsx("code",{children:n.ip})]}),e.jsxs("div",{children:[e.jsx("small",{children:"Detection Source"}),e.jsx("strong",{children:n.detectionSource})]}),e.jsxs("div",{children:[e.jsx("small",{children:"Auto-Detected"}),e.jsx("span",{style:{color:n.isAutoDetected?y?"#34d399":"#059669":y?"#fbbf24":"#d97706",fontWeight:700},children:n.isAutoDetected?"YES ✓":"NO (Fallback)"})]}),e.jsxs("div",{children:[e.jsx("small",{children:"Currency & Decimals"}),e.jsxs("strong",{children:[(M=n.country)==null?void 0:M.currency_code," (",(U=n.country)==null?void 0:U.currency_symbol,") · ",(B=n.country)==null?void 0:B.decimal_precision," dec"]})]}),e.jsxs("div",{children:[e.jsx("small",{children:"Monthly Spend"}),e.jsxs("strong",{children:[(L=n.country)==null?void 0:L.currency_symbol,((F=n.country)==null?void 0:F.daily_min_budget)*30," / month"]})]}),e.jsxs("div",{children:[e.jsx("small",{children:"Applicable Tax"}),e.jsxs("strong",{children:[(O=n.country)==null?void 0:O.tax_name," (",(W=n.country)==null?void 0:W.tax_rate,"%)"]})]})]})]})]})}),p==="logs"&&e.jsxs("div",{className:"cp-card",children:[e.jsx("div",{className:"cp-card-header",children:e.jsxs("div",{children:[e.jsx("h3",{style:{margin:0,fontSize:"1.1rem",color:"var(--adm-text-primary, #0f172a)"},children:"Pricing Modification Audit Logs"}),e.jsx("p",{style:{margin:"4px 0 0",color:"var(--adm-text-muted, #64748b)",fontSize:"0.85rem"},children:"Permanent audit log of every daily rate, tax rate, or currency change made by Super Admin."})]})}),e.jsx(V,{title:"Pricing Modification Audit Logs",exportFilename:"sa-country-pricing-audit",defaultPageSize:15,children:e.jsxs("table",{className:"cp-table",children:[e.jsx("thead",{children:e.jsxs("tr",{children:[e.jsx("th",{children:"Timestamp"}),e.jsx("th",{children:"Action"}),e.jsx("th",{children:"Country"}),e.jsx("th",{children:"Modified By"}),e.jsx("th",{children:"Details / Changes"})]})}),e.jsxs("tbody",{children:[v.map(a=>{var t;return e.jsxs("tr",{children:[e.jsx("td",{children:e.jsx("small",{className:"cp-muted-text",children:new Date(a.created_at).toLocaleString("en-US",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})})}),e.jsx("td",{children:e.jsx("span",{className:`cp-action-tag ${a.action}`,children:(t=a.action)==null?void 0:t.toUpperCase()})}),e.jsx("td",{children:e.jsx("strong",{children:a.country_code})}),e.jsx("td",{children:e.jsx("code",{children:a.changed_by})}),e.jsx("td",{children:e.jsx("pre",{className:"cp-log-json",children:JSON.stringify(a.new_values||a.old_values,null,2)})})]},a.id)}),v.length===0&&e.jsx("tr",{children:e.jsx("td",{colSpan:5,style:{textAlign:"center",padding:"36px",color:"var(--adm-text-muted, #94a3b8)"},children:"No rate adjustments logged yet. Initial rates seeded into MongoDB master."})})]})]})})]}),Z&&e.jsx("div",{className:"cp-modal-backdrop",onClick:()=>x(!1),children:e.jsxs("div",{className:"cp-modal-card",onClick:a=>a.stopPropagation(),children:[e.jsxs("div",{className:"cp-modal-header",children:[e.jsx("h3",{children:m?`Edit ${m.country_name} (${m.country_code})`:"Add New Country Pricing"}),e.jsx("button",{type:"button",onClick:()=>x(!1),className:"cp-modal-close",children:e.jsx(ge,{size:18})})]}),e.jsxs("form",{onSubmit:re,className:"cp-modal-form",children:[e.jsxs("div",{className:"cp-form-row-2",children:[e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Country Name *"}),e.jsx("input",{type:"text",required:!0,placeholder:"e.g. Germany",value:r.country_name,onChange:a=>i({...r,country_name:a.target.value})})]}),e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"ISO 2-Letter Code *"}),e.jsx("input",{type:"text",required:!0,maxLength:2,placeholder:"e.g. DE",value:r.country_code,disabled:!!m,onChange:a=>i({...r,country_code:a.target.value.toUpperCase()})})]})]}),e.jsxs("div",{className:"cp-form-row-3",children:[e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Currency Code *"}),e.jsx("input",{type:"text",required:!0,placeholder:"e.g. EUR",value:r.currency_code,onChange:a=>i({...r,currency_code:a.target.value.toUpperCase()})})]}),e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Symbol *"}),e.jsx("input",{type:"text",required:!0,placeholder:"e.g. €",value:r.currency_symbol,onChange:a=>i({...r,currency_symbol:a.target.value})})]}),e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Flag Emoji"}),e.jsx("input",{type:"text",placeholder:"e.g. 🇩🇪",value:r.flag_emoji,onChange:a=>i({...r,flag_emoji:a.target.value})})]})]}),e.jsxs("div",{className:"cp-form-row-3",children:[e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Daily Min Budget *"}),e.jsx("input",{type:"number",step:"any",min:"1",required:!0,value:r.daily_min_budget,onChange:a=>i({...r,daily_min_budget:a.target.value})})]}),e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Min Wallet Top-Up"}),e.jsx("input",{type:"number",step:"any",min:"1",value:r.min_wallet_topup,onChange:a=>i({...r,min_wallet_topup:a.target.value})})]}),e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Phone Dialing Code"}),e.jsx("input",{type:"text",placeholder:"e.g. +49",value:r.phone_code,onChange:a=>i({...r,phone_code:a.target.value})})]})]}),e.jsxs("div",{className:"cp-form-row-3",children:[e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Tax Name"}),e.jsx("input",{type:"text",placeholder:"e.g. VAT, GST",value:r.tax_name,onChange:a=>i({...r,tax_name:a.target.value})})]}),e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Tax Rate (%)"}),e.jsx("input",{type:"number",step:"0.1",min:"0",max:"100",value:r.tax_rate,onChange:a=>i({...r,tax_rate:a.target.value})})]}),e.jsxs("div",{className:"cp-input-group",children:[e.jsx("label",{children:"Gateway"}),e.jsxs("select",{value:r.payment_gateway,onChange:a=>i({...r,payment_gateway:a.target.value}),children:[e.jsx("option",{value:"razorpay",children:"Razorpay"}),e.jsx("option",{value:"stripe",children:"Stripe"}),e.jsx("option",{value:"manual_bank",children:"Manual Bank UTR"})]})]})]}),e.jsx("div",{className:"cp-form-row-2",style:{marginTop:"12px",alignItems:"center"},children:e.jsxs("label",{style:{display:"flex",alignItems:"center",gap:"8px",cursor:"pointer",color:"var(--adm-text-primary, #0f172a)"},children:[e.jsx("input",{type:"checkbox",checked:r.is_active,onChange:a=>i({...r,is_active:a.target.checked})}),e.jsx("span",{style:{fontWeight:600},children:"Active for Public IP Detection & Selection"})]})}),e.jsxs("div",{className:"cp-modal-footer",children:[e.jsx("button",{type:"button",onClick:()=>x(!1),className:"cp-btn-secondary",children:"Cancel"}),e.jsx("button",{type:"submit",className:"cp-btn-primary",children:"Save Regional Pricing"})]})]})]})}),e.jsx("style",{children:`
        .country-pricing-desk {
          padding: 0;
          width: 100%;
          color: var(--adm-text-primary, #0f172a);
        }

        .cp-alert-banner {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 18px;
          border-radius: 10px;
          margin-bottom: 20px;
          font-weight: 600;
        }
        .cp-alert-banner.success {
          background: #ecfdf5;
          color: #065f46;
          border: 1px solid #a7f3d0;
        }
        .cp-alert-banner.error {
          background: #fef2f2;
          color: #991b1b;
          border: 1px solid #fecaca;
        }
        [data-admin-theme="dark"] .cp-alert-banner.success {
          background: rgba(16, 185, 129, 0.14);
          color: #6ee7b7;
          border-color: rgba(16, 185, 129, 0.35);
        }
        [data-admin-theme="dark"] .cp-alert-banner.error {
          background: rgba(239, 68, 68, 0.14);
          color: #fca5a5;
          border-color: rgba(239, 68, 68, 0.35);
        }

        .cp-kpi-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 16px;
          margin-bottom: 20px;
        }
        .cp-kpi-card {
          background: var(--adm-bg-card, #ffffff);
          padding: 18px;
          border-radius: 14px;
          border: 1px solid var(--adm-border, #e2e8f0);
          box-shadow: var(--adm-shadow-card, 0 1px 3px rgba(0, 0, 0, 0.05));
        }
        .cp-kpi-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          color: var(--adm-text-muted, #64748b);
          font-size: 0.84rem;
          font-weight: 600;
        }
        .cp-kpi-value {
          font-size: 1.55rem;
          font-weight: 800;
          color: var(--adm-text-primary, #0f172a);
          margin: 8px 0 4px;
        }
        .cp-kpi-sub {
          font-size: 0.78rem;
          color: var(--adm-text-muted, #94a3b8);
        }

        .cp-controls-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 18px;
          flex-wrap: wrap;
          gap: 12px;
        }
        .cp-tabs {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          overflow: visible;
          max-width: 100%;
        }
        .cp-tab-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 16px;
          border-radius: 9px;
          border: 1px solid var(--adm-border, #e2e8f0);
          background: var(--adm-bg-card, #ffffff);
          color: var(--adm-text-body, #475569);
          font-weight: 600;
          font-size: 0.86rem;
          cursor: pointer;
          transition: all 0.2s;
        }
        .cp-tab-btn:hover {
          border-color: var(--adm-border-strong, #cbd5e1);
          color: var(--adm-text-primary, #0f172a);
        }
        .cp-tab-btn.active {
          background: #4f46e5;
          color: #ffffff;
          border-color: #4f46e5;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
        }
        .cp-add-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 16px;
          background: #059669;
          color: #ffffff;
          border: none;
          border-radius: 9px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.16s ease;
        }
        .cp-add-btn:hover {
          background: #047857;
        }

        .cp-card {
          background: var(--adm-bg-card, #ffffff);
          border-radius: 14px;
          border: 1px solid var(--adm-border, #e2e8f0);
          overflow: visible;
          box-shadow: var(--adm-shadow-card, 0 1px 3px rgba(0, 0, 0, 0.05));
        }
        .cp-card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
          padding: 16px 20px;
          border-radius: 14px 14px 0 0;
          border-bottom: 1px solid var(--adm-border, #e2e8f0);
        }
        .cp-search-wrap {
          display: flex;
          align-items: center;
          gap: 8px;
          background: var(--adm-bg-input, #f8fafc);
          border: 1px solid var(--adm-border-strong, #cbd5e1);
          padding: 6px 12px;
          border-radius: 8px;
          width: min(320px, 100%);
        }
        .cp-search-wrap input {
          border: none !important;
          background: transparent !important;
          box-shadow: none !important;
          color: var(--adm-text-primary, #0f172a) !important;
          outline: none;
          font-size: 0.88rem;
          width: 100%;
          padding: 2px 0 !important;
        }
        .cp-count-pill {
          font-size: 0.8rem;
          color: var(--adm-text-muted, #64748b);
          font-weight: 600;
        }
        .cp-muted-text {
          color: var(--adm-text-muted, #64748b);
        }

        .cp-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.88rem;
          text-align: left;
          color: var(--adm-text-body, #334155);
        }
        .cp-table th {
          background: var(--adm-bg-subtle, #f8fafc);
          padding: 12px 16px;
          color: var(--adm-text-muted, #475569);
          font-weight: 700;
          font-size: 0.78rem;
          text-transform: uppercase;
          letter-spacing: 0.03em;
          border-bottom: 1px solid var(--adm-border, #e2e8f0);
        }
        .cp-table td {
          padding: 14px 16px;
          border-bottom: 1px solid var(--adm-border-subtle, #f1f5f9);
          vertical-align: middle;
          color: var(--adm-text-body, #334155);
        }
        .cp-table td strong {
          color: var(--adm-text-primary, #0f172a);
        }
        .cp-table tbody tr:hover {
          background: var(--adm-bg-hover, #f8fafc);
        }
        .inactive-row {
          opacity: 0.6;
          background: var(--adm-bg-subtle, #fafafa);
        }

        .cp-country-cell {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .cp-flag {
          font-size: 1.5rem;
          line-height: 1;
        }
        .cp-iso-code {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 2px;
        }
        .cp-iso-code code {
          background: var(--adm-bg-muted, #f1f5f9);
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 0.75rem;
          color: var(--adm-text-secondary, #475569);
        }
        .default-pill {
          background: #dbeafe;
          color: #1e40af;
          font-size: 0.7rem;
          padding: 1px 6px;
          border-radius: 4px;
          font-weight: 700;
        }
        [data-admin-theme="dark"] .default-pill {
          background: rgba(59, 130, 246, 0.2);
          color: #93c5fd;
        }

        .cp-rate-tag {
          font-size: 1rem;
          color: #059669;
        }
        .cp-rate-tag strong {
          color: inherit;
        }
        [data-admin-theme="dark"] .cp-rate-tag {
          color: #34d399;
        }
        .cp-rate-tag .unit {
          color: var(--adm-text-muted, #64748b);
          font-size: 0.8rem;
        }
        .cp-monthly-tag {
          font-weight: 700;
          color: var(--adm-text-primary, #0f172a);
        }
        .cp-tax-pill {
          display: inline-block;
          background: var(--adm-bg-muted, #f1f5f9);
          color: var(--adm-text-body, #334155);
          padding: 3px 8px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
        }
        .cp-gateway-code {
          background: #ede9fe;
          color: #6d28d9;
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 0.78rem;
        }
        [data-admin-theme="dark"] .cp-gateway-code {
          background: rgba(139, 92, 246, 0.2);
          color: #c4b5fd;
        }

        .cp-status-pill {
          border: none;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
        }
        .cp-status-pill.active {
          background: #dcfce7;
          color: #15803d;
        }
        .cp-status-pill.inactive {
          background: #fee2e2;
          color: #b91c1c;
        }
        [data-admin-theme="dark"] .cp-status-pill.active {
          background: rgba(16, 185, 129, 0.18);
          color: #34d399;
        }
        [data-admin-theme="dark"] .cp-status-pill.inactive {
          background: rgba(239, 68, 68, 0.18);
          color: #fca5a5;
        }

        .cp-edit-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: var(--adm-bg-subtle, #f8fafc);
          border: 1px solid var(--adm-border-strong, #cbd5e1);
          color: var(--adm-text-body, #334155);
          padding: 5px 10px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
        }
        .cp-edit-btn:hover {
          background: var(--adm-bg-muted, #f1f5f9);
          color: var(--adm-text-primary, #0f172a);
        }

        .cp-preset-ip-btn {
          background: var(--adm-bg-muted, #f1f5f9);
          border: 1px solid var(--adm-border-strong, #cbd5e1);
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 0.82rem;
          cursor: pointer;
          font-weight: 600;
          color: var(--adm-text-body, #334155);
        }
        .cp-preset-ip-btn:hover {
          background: var(--adm-bg-hover, #e2e8f0);
          color: var(--adm-text-primary, #0f172a);
        }

        .cp-test-result-box {
          background: var(--adm-bg-subtle, #f8fafc);
          border: 1px solid var(--adm-border-strong, #cbd5e1);
          border-radius: 10px;
          padding: 20px;
        }
        .cp-test-details-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 16px;
          margin-top: 14px;
          padding-top: 14px;
          border-top: 1px solid var(--adm-border, #e2e8f0);
          color: var(--adm-text-primary, #0f172a);
        }
        .cp-test-details-grid small {
          display: block;
          color: var(--adm-text-muted, #64748b);
          font-size: 0.75rem;
          text-transform: uppercase;
          margin-bottom: 4px;
        }

        .cp-action-tag {
          font-size: 0.72rem;
          font-weight: 800;
          padding: 2px 6px;
          border-radius: 4px;
        }
        .cp-action-tag.insert { background: #dcfce7; color: #15803d; }
        .cp-action-tag.update { background: #dbeafe; color: #1e40af; }
        [data-admin-theme="dark"] .cp-action-tag.insert { background: rgba(16, 185, 129, 0.18); color: #34d399; }
        [data-admin-theme="dark"] .cp-action-tag.update { background: rgba(59, 130, 246, 0.2); color: #93c5fd; }

        .cp-log-json {
          margin: 0;
          font-size: 0.72rem;
          max-height: 80px;
          overflow-y: auto;
          background: var(--adm-bg-muted, #f1f5f9);
          color: var(--adm-text-secondary, #1e293b);
          padding: 6px 8px;
          border-radius: 6px;
        }

        .cp-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.65);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 16px;
        }
        .cp-modal-card {
          background: var(--adm-bg-card, #ffffff);
          border: 1px solid var(--adm-border, #e2e8f0);
          border-radius: 14px;
          width: 100%;
          max-width: 600px;
          max-height: min(90dvh, 740px);
          display: flex;
          flex-direction: column;
          box-shadow: var(--adm-shadow-modal, 0 20px 25px -5px rgba(0, 0, 0, 0.2));
          overflow: hidden;
        }
        .cp-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 20px;
          border-bottom: 1px solid var(--adm-border, #e2e8f0);
          flex-shrink: 0;
        }
        .cp-modal-header h3 {
          margin: 0;
          font-size: 1.15rem;
          color: var(--adm-text-primary, #0f172a);
        }
        .cp-modal-close {
          background: transparent;
          border: none;
          color: var(--adm-text-muted, #64748b);
          cursor: pointer;
          padding: 4px;
          border-radius: 6px;
        }
        .cp-modal-close:hover {
          background: var(--adm-bg-muted, #f1f5f9);
          color: var(--adm-text-primary, #0f172a);
        }
        .cp-modal-form {
          padding: 20px;
          overflow-y: auto;
          flex: 1 1 auto;
        }
        .cp-form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
          margin-bottom: 14px;
        }
        .cp-form-row-3 {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 14px;
          margin-bottom: 14px;
        }
        .cp-input-group label {
          display: block;
          font-size: 0.8rem;
          font-weight: 700;
          color: var(--adm-text-body, #334155);
          margin-bottom: 4px;
        }
        .cp-input-group input, .cp-input-group select {
          width: 100%;
          padding: 8px 12px;
          border-radius: 8px;
          border: 1px solid var(--adm-border-strong, #cbd5e1);
          background: var(--adm-bg-input, #ffffff);
          color: var(--adm-text-primary, #0f172a);
          font-size: 0.88rem;
          outline: none;
        }
        .cp-input-group input:focus, .cp-input-group select:focus {
          border-color: #4f46e5;
        }
        .cp-modal-footer {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 20px;
          padding-top: 16px;
          border-top: 1px solid var(--adm-border, #f1f5f9);
        }
        .cp-btn-secondary {
          background: var(--adm-bg-muted, #f1f5f9);
          color: var(--adm-text-body, #334155);
          border: 1px solid var(--adm-border-strong, #cbd5e1);
          padding: 8px 16px;
          border-radius: 8px;
          font-weight: 600;
          cursor: pointer;
        }
        .cp-btn-primary {
          background: #4f46e5;
          color: #ffffff;
          border: none;
          padding: 8px 18px;
          border-radius: 8px;
          font-weight: 700;
          cursor: pointer;
        }
        @media (max-width: 640px) {
          .cp-form-row-2,
          .cp-form-row-3 {
            grid-template-columns: 1fr;
          }
          .cp-modal-footer {
            flex-wrap: wrap;
          }
          .cp-tab-btn {
            font-size: 0.8rem;
            padding: 7px 11px;
          }
        }
      `})]})}export{Ne as default};
