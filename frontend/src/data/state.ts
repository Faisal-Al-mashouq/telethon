import type {
  AggregatorCase,
  Case,
  ChatSession,
  Customer,
  CustomerNotification,
  Incident,
  McpActivity,
  Order,
} from "./types";

/** Everything the demo knows. Persisted to localStorage so the story survives a reload. */
export interface DemoData {
  version: 1;
  demoStartedAt: number;
  customers: Record<string, Customer>;
  orders: Record<string, Order>;
  cases: Record<string, Case>;
  incidents: Record<string, Incident>;
  aggregatorCases: Record<string, AggregatorCase>;
  mcpLog: McpActivity[];
  notifications: CustomerNotification[];
  chat: ChatSession;
  /** Aggregator agents connected over MCP work their cases automatically. */
  agentAuto: boolean;
  counters: {
    case: number;
    incident: number;
    aggregatorCase: number;
    customer: number;
    seq: number;
  };
}
