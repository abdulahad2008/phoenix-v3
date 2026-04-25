# AI Disclosure Guide — Phoenix V2.0

## Qoidalar

### Instagram Bio
Brend bio'siga qo'shilishi kerak:
> "AI yordamchi 24/7 javob beradi"

### DM Birinchi Xabar
Har yangi DM suhbatda AI disclosure:
> "Salom! Men {Brand} AI yordamchisiman. Sizga qanday yordam beray?"

### Opt-Out
Foydalanuvchi istalgan vaqtda "STOP" yozsa:
1. AI avtomatik to'xtaydi
2. Inson operator 10 daqiqa ichida javob beradi
3. Conversation status: awaiting_human

### Comment Reply
Brand config bo'yicha optional:
- `disclosure.comment_reply_badge`: true → javob oxirida subtle AI belgi

## Tekshiruv
`tsx scripts/compliance-check.ts` — har brend uchun disclosure sozlamalarini tekshiradi
