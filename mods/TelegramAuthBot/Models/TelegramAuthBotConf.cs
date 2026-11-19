namespace TelegramAuthBot.Models
{
    public class TelegramAuthBotConf
    {
        public bool enable { get; set; } = true;

        public string bot_token { get; set; } = "";

        public string telegram_api_base { get; set; } = "";

        // false: no telegram gate, the stock password/CUB prompt is used.
        public bool telegram_gate { get; set; } = true;

        public string lampac_base_url { get; set; } = "http://127.0.0.1:9118";

        public int request_timeout_sec { get; set; } = 10;

        public string service_display_name { get; set; } = "Lampac NextGen Bot";

        public string mutations_api_secret { get; set; } = "";

        public long[] admin_chat_ids { get; set; }

        public long[] owner_telegram_ids { get; set; }

        public bool notify_admins_on_pending_provision { get; set; } = true;
    }
}
