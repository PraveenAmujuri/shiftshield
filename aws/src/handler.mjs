/**
 * AWS Lambda REST handler for ShiftShield.
 * Deployable via AWS SAM (see aws/template.yaml).
 * Requires @aws-sdk/client-dynamodb, @aws-sdk/lib-dynamodb, and @aws-sdk/client-s3
 * installed in aws/src when packaging for AWS Lambda.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  acknowledge_followup,
  adapt_plan_from_checkin,
  assess_shift_conditions,
  detect_overdue_checkin,
  record_worker_checkin,
} from '../../src/agent/index.js';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const s3 = new S3Client({});

const env = process.env;
const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
  'Access-Control-Allow-Headers': 'Content-Type,Idempotency-Key,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

const respond = (statusCode, body) => ({
  statusCode,
  headers,
  body: JSON.stringify(body),
});

async function loadPlaybooksFromS3() {
  const result = await s3.send(
    new GetObjectCommand({ Bucket: env.PLAYBOOKS_BUCKET, Key: 'playbooks.json' })
  );
  const text = await result.Body.transformToString();
  return JSON.parse(text);
}

async function writeAudit(action, entityId, details = {}) {
  await ddb.send(
    new PutCommand({
      TableName: env.AUDIT_TABLE,
      Item: {
        eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        action,
        entityId,
        details,
        timestamp: new Date().toISOString(),
      },
    })
  );
}

export async function handler(event) {
  const method = event.httpMethod || 'GET';
  const resource = event.resource || event.path || '';
  if (method === 'OPTIONS') return respond(200, { ok: true });

  try {
    const body = event.body ? JSON.parse(event.body) : {};
    const params = event.pathParameters || {};

    if (method === 'POST' && resource === '/workers') {
      if (!body.workerId || !body.displayName) {
        return respond(400, { error: 'workerId and displayName are required.' });
      }
      await ddb.send(new PutCommand({ TableName: env.WORKERS_TABLE, Item: body }));
      await writeAudit('worker_saved', body.workerId);
      return respond(201, body);
    }

    if (method === 'GET' && resource === '/workers/{workerId}') {
      const out = await ddb.send(
        new GetCommand({ TableName: env.WORKERS_TABLE, Key: { workerId: params.workerId } })
      );
      if (!out.Item) return respond(404, { error: 'Worker not found.' });
      return respond(200, out.Item);
    }

    if (method === 'POST' && resource === '/shifts') {
      if (!body.shiftId || !body.workerId) {
        return respond(400, { error: 'shiftId and workerId are required.' });
      }
      await ddb.send(new PutCommand({ TableName: env.SHIFTS_TABLE, Item: body }));
      await writeAudit('shift_created', body.shiftId, { workerId: body.workerId });
      return respond(201, body);
    }

    if (method === 'GET' && resource === '/shifts/{shiftId}') {
      const out = await ddb.send(
        new GetCommand({ TableName: env.SHIFTS_TABLE, Key: { shiftId: params.shiftId } })
      );
      if (!out.Item) return respond(404, { error: 'Shift not found.' });
      return respond(200, out.Item);
    }

    if (method === 'POST' && resource === '/shifts/{shiftId}/assess') {
      const assessment = assess_shift_conditions(body);
      return respond(200, assessment);
    }

    if (method === 'POST' && resource === '/shifts/{shiftId}/checkins') {
      const shiftOut = await ddb.send(
        new GetCommand({ TableName: env.SHIFTS_TABLE, Key: { shiftId: params.shiftId } })
      );
      if (!shiftOut.Item) return respond(404, { error: 'Shift not found.' });

      const idempotencyKey =
        event.headers?.['Idempotency-Key'] ||
        event.headers?.['idempotency-key'] ||
        body.idempotencyKey;

      const checkin = record_worker_checkin({
        ...body,
        shiftId: params.shiftId,
        idempotencyKey,
        syncStatus: 'synced',
        isOnline: true,
      });

      // Conditional put prevents overwriting an existing check-in record
      await ddb.send(
        new PutCommand({
          TableName: env.CHECKINS_TABLE,
          Item: checkin,
          ConditionExpression: 'attribute_not_exists(checkinId)',
        })
      );

      const playbooks = await loadPlaybooksFromS3();
      const updatedPlan = adapt_plan_from_checkin({
        currentPlan: shiftOut.Item.plan,
        checkin,
        playbooks,
      });

      await ddb.send(
        new PutCommand({
          TableName: env.SHIFTS_TABLE,
          Item: {
            ...shiftOut.Item,
            checkInIntervalMin: updatedPlan.recommendedCheckInIntervalMin,
            plan: updatedPlan,
            syncStatus: 'synced',
          },
        })
      );

      await writeAudit('checkin_recorded', checkin.checkinId, { shiftId: params.shiftId });
      return respond(201, { checkin, plan: updatedPlan });
    }

    if (method === 'POST' && resource === '/shifts/{shiftId}/adapt') {
      const playbooks = await loadPlaybooksFromS3();
      const updatedPlan = adapt_plan_from_checkin({
        currentPlan: body.currentPlan,
        checkin: body.checkin,
        playbooks,
      });
      return respond(200, updatedPlan);
    }

    if (method === 'GET' && resource === '/buddies/{buddyId}/dashboard') {
      const workersScan = await ddb.send(new ScanCommand({ TableName: env.WORKERS_TABLE }));
      const consentedWorkers = (workersScan.Items || []).filter(
        (w) => w.buddyId === params.buddyId && w.consent?.shareShiftStatus === true
      );

      const followupsOut = await ddb.send(
        new QueryCommand({
          TableName: env.FOLLOWUPS_TABLE,
          IndexName: 'BuddyFollowupsIndex',
          KeyConditionExpression: 'buddyId = :b',
          ExpressionAttributeValues: { ':b': params.buddyId },
        })
      );

      const rows = [];
      for (const worker of consentedWorkers) {
        const shiftsOut = await ddb.send(
          new QueryCommand({
            TableName: env.SHIFTS_TABLE,
            IndexName: 'WorkerShiftsIndex',
            KeyConditionExpression: 'workerId = :w',
            ExpressionAttributeValues: { ':w': worker.workerId },
          })
        );
        const activeShift = (shiftsOut.Items || []).find((s) => s.status === 'active') || null;
        let overdue = null;
        let lastCheckin = null;

        if (activeShift) {
          const chkOut = await ddb.send(
            new QueryCommand({
              TableName: env.CHECKINS_TABLE,
              IndexName: 'ShiftCheckinsIndex',
              KeyConditionExpression: 'shiftId = :s',
              ExpressionAttributeValues: { ':s': activeShift.shiftId },
            })
          );
          const list = (chkOut.Items || []).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          lastCheckin = list[0] || null;
          overdue = detect_overdue_checkin({ shift: activeShift, checkins: list });
        }

        // Enforce consent filtering server-side
        rows.push({
          workerId: worker.workerId,
          displayName: worker.displayName,
          workCategory: worker.workCategory,
          activeShift: activeShift
            ? {
                shiftId: activeShift.shiftId,
                startTime: activeShift.startTime,
                endTime: activeShift.endTime,
                status: activeShift.status,
              }
            : null,
          overdue,
          lastCheckin:
            lastCheckin && worker.consent?.shareCheckinDetails
              ? {
                  createdAt: lastCheckin.createdAt,
                  clothingCondition: lastCheckin.clothingCondition,
                  reviewStatus: lastCheckin.reviewStatus,
                  note: worker.consent?.sharePersonalNotes ? lastCheckin.note : null,
                }
              : lastCheckin
                ? { createdAt: lastCheckin.createdAt, detailsWithheldByConsent: true }
                : null,
        });
      }

      return respond(200, { workers: rows, followups: followupsOut.Items || [] });
    }

    if (method === 'POST' && resource === '/followups/{followupId}/acknowledge') {
      const out = await ddb.send(
        new GetCommand({ TableName: env.FOLLOWUPS_TABLE, Key: { followupId: params.followupId } })
      );
      if (!out.Item) return respond(404, { error: 'Follow-up not found.' });

      const updated = acknowledge_followup({
        followup: out.Item,
        buddyName: body.buddyName,
        actionTaken: body.actionTaken,
        outcomeNote: body.outcomeNote,
        isOnline: true,
      });
      updated.syncStatus = 'synced';
      await ddb.send(new PutCommand({ TableName: env.FOLLOWUPS_TABLE, Item: updated }));
      await writeAudit('followup_acknowledged', params.followupId, { actionTaken: body.actionTaken });
      return respond(200, updated);
    }

    if (method === 'GET' && resource === '/playbooks') {
      const playbooks = await loadPlaybooksFromS3();
      return respond(200, { playbooks });
    }

    return respond(404, { error: 'Endpoint not found.' });
  } catch (err) {
    if (err?.name === 'ConditionalCheckFailedException') {
      return respond(409, { error: 'Duplicate check-in ignored safely.' });
    }
    return respond(500, { error: err?.message || 'Unexpected server error.' });
  }
}
