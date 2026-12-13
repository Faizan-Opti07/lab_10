import { Injectable } from '@nestjs/common';
import { trace } from '../common/request-context';
import { DatabaseService } from '../database/database.service';

export interface Subscriber {
  id: number;
  email: string;
  subscribedAt: string;
}

@Injectable()
export class NewsletterService {
  constructor(private readonly db: DatabaseService) {}

  async findAll(query: { search?: string } = {}) {
    trace('service', 'NewsletterService.findAll');
    const params = query.search ? [query.search] : [];
    const { rows } = await this.db.query(
      `SELECT id, email, subscribed_at FROM newsletter_subscribers
       ${query.search ? 'WHERE strpos(email, lower($1)) > 0' : ''}
       ORDER BY id`,
      params,
    );
    const data: Subscriber[] = rows.map((r) => ({
      id: r.id,
      email: r.email,
      subscribedAt: new Date(r.subscribed_at).toISOString(),
    }));
    return { total: data.length, data };
  }

  async subscribe({ email }: { email: string }) {
    trace('service', 'NewsletterService.subscribe');
    // The UNIQUE constraint makes this safe under concurrent requests.
    await this.db.query(
      'INSERT INTO newsletter_subscribers (email) VALUES (lower($1)) ON CONFLICT (email) DO NOTHING',
      [email],
    );
    // Same answer either way, so the form can't be used to discover who is subscribed.
    return { message: "You're on the list. Watch your inbox for lab drops and restocks." };
  }
}
