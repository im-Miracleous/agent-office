import type { AgentEntity } from '../agents/AgentEntity';
import { animateDrawerClose, animateDrawerOpen } from '../core/AnimationTweens';
import type { InputManager } from '../core/InputManager';

export class AgentDrawer {
  private readonly drawerEl: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly providerEl: HTMLElement;
  private readonly roleEl: HTMLElement;
  private readonly statusDotEl: HTMLElement;
  private readonly statusLabelEl: HTMLElement;
  private readonly messagesEl: HTMLElement;
  private readonly quickPromptsEl: HTMLElement;
  private readonly formEl: HTMLFormElement;
  private readonly inputEl: HTMLInputElement;
  private readonly input: InputManager;
  private readonly onCloseCallback: () => void;

  private activeAgent: AgentEntity | null = null;
  private unsubscribeAgent: (() => void) | null = null;
  private closing = false;

  constructor(uiRoot: HTMLElement, input: InputManager, onCloseCallback: () => void) {
    this.input = input;
    this.onCloseCallback = onCloseCallback;

    const wrapper = document.createElement('aside');
    wrapper.className = 'agent-drawer';
    wrapper.innerHTML = `
      <div class="drawer-header">
        <div class="drawer-agent-meta">
          <div class="drawer-title-row">
            <h2 id="drawer-agent-name">Agent</h2>
            <span class="provider-tag" id="drawer-agent-provider">Gemini</span>
          </div>
          <div class="drawer-role" id="drawer-agent-role">Role</div>
          <div class="drawer-status-bar">
            <span class="status-dot idle" id="drawer-status-dot"></span>
            <span id="drawer-status-label">IDLE</span>
          </div>
        </div>
        <button class="btn-close" id="drawer-close-btn" title="Close (Esc)">✕</button>
      </div>
      <div class="drawer-messages" id="drawer-messages"></div>
      <div class="drawer-quick-prompts" id="drawer-quick-prompts"></div>
      <form class="drawer-composer" id="drawer-form">
        <input
          type="text"
          id="drawer-input"
          placeholder="Assign a task or ask a question..."
          autocomplete="off"
        />
        <button type="submit">Send</button>
      </form>
    `;
    uiRoot.appendChild(wrapper);

    this.drawerEl = wrapper;
    this.nameEl = wrapper.querySelector('#drawer-agent-name')!;
    this.providerEl = wrapper.querySelector('#drawer-agent-provider')!;
    this.roleEl = wrapper.querySelector('#drawer-agent-role')!;
    this.statusDotEl = wrapper.querySelector('#drawer-status-dot')!;
    this.statusLabelEl = wrapper.querySelector('#drawer-status-label')!;
    this.messagesEl = wrapper.querySelector('#drawer-messages')!;
    this.quickPromptsEl = wrapper.querySelector('#drawer-quick-prompts')!;
    this.formEl = wrapper.querySelector('#drawer-form')!;
    this.inputEl = wrapper.querySelector('#drawer-input')!;

    wrapper.querySelector('#drawer-close-btn')!.addEventListener('click', () => {
      this.close(true);
    });

    this.input.onAction('EscapeModal', () => {
      if (this.activeAgent) {
        this.close(true);
      }
    });

    this.formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.activeAgent) return;
      const text = this.inputEl.value.trim();
      if (!text) return;
      this.inputEl.value = '';
      this.activeAgent.submitUserPrompt(text);
    });
  }

  public open(agent: AgentEntity): void {
    this.closing = false;
    if (this.unsubscribeAgent) {
      this.unsubscribeAgent();
      this.unsubscribeAgent = null;
    }

    this.activeAgent = agent;
    this.input.setUiModalOpen(true);

    this.renderHeaderAndQuickPrompts(agent);
    this.renderMessages(agent);

    this.unsubscribeAgent = agent.onChange(() => {
      if (this.activeAgent === agent) {
        this.renderStatus(agent);
        this.renderMessages(agent);
      }
    });

    animateDrawerOpen(this.drawerEl);
    window.setTimeout(() => {
      this.inputEl.focus();
    }, 80);
  }

  public close(relockPointer: boolean): void {
    if (!this.activeAgent || this.closing) return;
    this.closing = true;

    if (this.unsubscribeAgent) {
      this.unsubscribeAgent();
      this.unsubscribeAgent = null;
    }
    this.activeAgent = null;

    animateDrawerClose(this.drawerEl, () => {
      this.closing = false;
      this.input.setUiModalOpen(false);
      this.onCloseCallback();
      if (relockPointer) {
        this.input.requestPointerLock();
      }
    });
  }

  private renderHeaderAndQuickPrompts(agent: AgentEntity): void {
    this.nameEl.textContent = agent.profile.name;
    this.providerEl.textContent = agent.profile.modelProvider;
    this.roleEl.textContent = `${agent.profile.role} · ${agent.stationConfig.department}`;
    this.renderStatus(agent);

    this.quickPromptsEl.innerHTML = '';
    for (const qp of agent.profile.quickPrompts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-prompt-btn';
      btn.textContent = qp;
      btn.addEventListener('click', () => {
        agent.submitUserPrompt(qp);
      });
      this.quickPromptsEl.appendChild(btn);
    }
  }

  private renderStatus(agent: AgentEntity): void {
    const st = agent.getStatus();
    this.statusDotEl.className = `status-dot ${st}`;
    this.statusLabelEl.textContent = `${st.toUpperCase()} — ${agent.getCurrentTask()}`;
  }

  private renderMessages(agent: AgentEntity): void {
    this.messagesEl.innerHTML = agent
      .getMessages()
      .map(
        (m) => `
          <div class="chat-bubble ${m.sender}">
            <div>${escapeHtml(m.text)}</div>
            <span class="chat-time">${escapeHtml(m.timestamp)}</span>
          </div>
        `,
      )
      .join('');
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
