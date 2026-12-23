// Wording of the profile's tap-to-pick choices, kept in one place so it can be translated.
import { SECTORS } from '../engine/health';

export interface PickGroup {
  field: 'goal' | 'style' | 'rules';
  label: string;
  /** False: picking one replaces another from the same group. */
  multi?: boolean;
  options: { label: string; text: string }[];
}

export const PICK_GROUPS: PickGroup[] = [
  { field: 'goal', label: 'What the money is for', options: [
    { label: 'Long-term growth', text: 'My main goal is long-term growth.' },
    { label: 'Retirement', text: 'I am saving for retirement.' },
    { label: 'Big purchase', text: 'I am saving for a big purchase.' },
    { label: 'Income', text: 'I want income from my investments.' },
  ] },
  { field: 'goal', label: 'Needed in', options: [
    { label: 'Under 3 years', text: 'I expect to need the money in under 3 years.' },
    { label: '3 to 10 years', text: 'I expect to need the money in 3 to 10 years.' },
    { label: '10+ years', text: 'I do not expect to need the money for 10 years or more.' },
  ] },
  { field: 'goal', label: 'Income needed', options: [
    { label: 'None', text: 'I do not need income from it now.' },
    { label: 'Some', text: 'I need some income from it.' },
    { label: 'Mainly', text: 'I mainly need income from it.' },
  ] },
  { field: 'style', label: 'Risk', options: [
    { label: 'Cautious', text: 'I am cautious and want to avoid big drops.' },
    { label: 'Balanced', text: 'I want a balance of growth and stability.' },
    { label: 'Big swings are fine', text: 'Big swings are fine with me.' },
  ] },
  { field: 'style', label: 'Experience', options: [
    { label: 'New', text: 'I am new to investing.' },
    { label: 'Some', text: 'I have some investing experience.' },
    { label: 'Experienced', text: 'I am an experienced investor.' },
  ] },
  { field: 'rules', label: 'Avoid', multi: true, options: [
    ...SECTORS.map(s => ({ label: s, text: `Avoid ${s} companies.` })),
    { label: 'Tobacco', text: 'Avoid tobacco companies.' },
    { label: 'Weapons', text: 'Avoid weapons makers.' },
  ] },
  { field: 'rules', label: 'Limits', multi: true, options: [
    { label: 'No company over 10%', text: 'Keep any single company under 10% of my portfolio.' },
    { label: 'No borrowing to invest', text: 'No borrowing money to invest.' },
  ] },
];

export const DRAFT_QUESTIONS = [
  { key: 'purpose', label: 'What is the money for, and when will you need it?' },
  { key: 'drop', label: 'How would you feel if it fell 20%?' },
  { key: 'avoid', label: 'Is there anything you want to avoid?' },
  { key: 'experience', label: 'How much have you invested before?' },
] as const;

export const DRAFT_NOTICE = "Only the answers you type here go to Anthropic's Claude to write a draft. Nothing about your holdings, amounts, accounts or who you are. Leave out names, account numbers and dollar amounts.";
