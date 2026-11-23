import{j as e}from"./vendor-react-CxL5iAmU.js";import{f as r,a as s}from"./index-DzFNa6QQ.js";import"./vendor-swal-0Z_61IYw.js";import"./vendor-icons-B2XLxLyD.js";function h({country:t,onBackToWebsite:a,onBackToLogin:n}){const i=r(t),o=s(t);return e.jsxs("main",{className:"country-pricing-unavailable checkout-page-main",children:[e.jsx("style",{children:`
        .checkout-page-main {
          max-width: 760px;
          margin: 64px auto;
          padding: 32px;
          box-sizing: border-box;
        }
        @media (max-width: 640px) {
          .checkout-page-main {
            margin: 24px auto;
            padding: 22px 16px;
          }
          .checkout-page-main h1 {
            font-size: 1.5rem;
            line-height: 1.25;
          }
          .checkout-page-actions {
            flex-direction: column;
            align-items: stretch;
          }
          .checkout-page-actions .btn {
            width: 100%;
            text-align: center;
            justify-content: center;
          }
        }
      `}),e.jsx("h1",{children:"Ad Mafia Growth Wallet"}),e.jsxs("p",{children:["Minimum daily growth budget: ",e.jsx("strong",{children:i})]}),e.jsxs("p",{children:["30-day growth projection: ",e.jsx("strong",{children:o})]}),e.jsx("p",{children:"Payment is not taken on this page. Sign in or register to continue to your Growth Wallet. Wallet credits are added only after the payment provider confirms the transaction on our server."}),(t==null?void 0:t.currency_code)==="USD"&&e.jsx("p",{role:"status",children:"International USD wallet payments are not enabled yet. No payment will be requested until gateway approval and verification testing are complete."}),e.jsxs("div",{className:"checkout-page-actions",style:{display:"flex",gap:12,flexWrap:"wrap",marginTop:24},children:[e.jsx("a",{className:"btn dark",href:"/register",children:"Register Business Account"}),e.jsx("button",{type:"button",className:"btn",onClick:n,children:"Sign in"}),e.jsx("button",{type:"button",className:"btn alt",onClick:a,children:"Back to website"})]})]})}export{h as default};
