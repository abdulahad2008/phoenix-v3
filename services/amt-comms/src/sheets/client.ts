import { google, type sheets_v4 } from "googleapis";
import { createLogger } from "@phoenix/observability";
import { mapLeadToRow, mapEventToRow, LEADS_HEADERS, EVENTS_HEADERS, type LeadData, type LeadEventData } from "./mapper.js";

const logger = createLogger("sheets-client");

export interface SheetsClientConfig {
  serviceAccountJson: string;
}

export class SheetsClient {
  private sheets: sheets_v4.Sheets;

  constructor(config: SheetsClientConfig) {
    const credentials = JSON.parse(config.serviceAccountJson);
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    this.sheets = google.sheets({ version: "v4", auth });
  }

  async createSpreadsheet(brandName: string): Promise<string> {
    const res = await this.sheets.spreadsheets.create({
      requestBody: {
        properties: { title: `Phoenix Leads — ${brandName}` },
        sheets: [
          {
            properties: { title: "Leads", index: 0 },
            data: [{ rowData: [{ values: LEADS_HEADERS.map(h => ({ userEnteredValue: { stringValue: h } })) }] }],
          },
          {
            properties: { title: "Events", index: 1 },
            data: [{ rowData: [{ values: EVENTS_HEADERS.map(h => ({ userEnteredValue: { stringValue: h } })) }] }],
          },
        ],
      },
    });
    const spreadsheetId = res.data.spreadsheetId!;
    logger.info({ spreadsheetId, brandName }, "Created spreadsheet");
    return spreadsheetId;
  }

  async upsertLead(spreadsheetId: string, lead: LeadData): Promise<void> {
    const readRes = await this.sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Leads!A:A",
    });
    const values = readRes.data.values ?? [];
    const rowIndex = values.findIndex(row => row[0] === lead.leadKey);
    const rowData = mapLeadToRow(lead);

    if (rowIndex >= 0) {
      const rowNumber = rowIndex + 1;
      await this.sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `Leads!A${rowNumber}:T${rowNumber}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [rowData] },
      });
      logger.info({ leadKey: lead.leadKey, row: rowNumber }, "Updated lead row");
    } else {
      await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "Leads!A:T",
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [rowData] },
      });
      logger.info({ leadKey: lead.leadKey }, "Appended new lead row");
    }
  }

  async appendEvent(spreadsheetId: string, event: LeadEventData): Promise<void> {
    await this.sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "Events!A:E",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [mapEventToRow(event)] },
    });
    logger.debug({ leadKey: event.leadKey, eventType: event.eventType }, "Appended event row");
  }
}
