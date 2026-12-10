// Central env access for edge functions. Secrets are set with `supabase secrets set` (never committed).
export const env = {
  supabaseUrl: () => Deno.env.get('SUPABASE_URL') ?? '',
  serviceRoleKey: () => Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  anonKey: () => Deno.env.get('SUPABASE_ANON_KEY') ?? '',
  anthropicKey: () => Deno.env.get('ANTHROPIC_API_KEY') ?? '',
  anthropicModel: () => Deno.env.get('ANTHROPIC_MODEL') || 'claude-haiku-4-5',
  /** true when no AI key is configured, or AI_MOCK=true: a deterministic mock classifier is used instead. */
  aiMock: () => Deno.env.get('AI_MOCK') === 'true' || !Deno.env.get('ANTHROPIC_API_KEY'),
  whatsappToken: () => Deno.env.get('WHATSAPP_TOKEN') ?? '',
  whatsappPhoneNumberId: () => Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') ?? '',
  whatsappVerifyToken: () => Deno.env.get('VERIFY_TOKEN') ?? '',
  whatsappAppSecret: () => Deno.env.get('WHATSAPP_APP_SECRET') ?? '', // optional: enables signature check
  graphVersion: () => Deno.env.get('WHATSAPP_GRAPH_VERSION') || 'v23.0',
  statusTemplate: () => Deno.env.get('WHATSAPP_STATUS_TEMPLATE') ?? '', // optional approved template for >24h updates
  templateLang: () => Deno.env.get('WHATSAPP_TEMPLATE_LANG') || 'en',
  /** Optional: base URL of the deployed dashboard; B3 links to {base}/r/{ref} (public status page). */
  publicStatusBaseUrl: () => Deno.env.get('PUBLIC_STATUS_BASE_URL') ?? '',
  notifySecret: () => Deno.env.get('NOTIFY_SECRET') ?? '',
};
