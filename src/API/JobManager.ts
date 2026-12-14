//----------------------------------------------------------------------------------------------------------------------
//Imports from VUE
//----------------------------------------------------------------------------------------------------------------------
import { ref } from 'vue';
import type { Ref } from 'vue';
//----------------------------------------------------------------------------------------------------------------------
//MAPTORIUM CLASS to get data from Server
//----------------------------------------------------------------------------------------------------------------------
import request from './ajax';
import { requestByKeyPath } from './ajax';
//----------------------------------------------------------------------------------------------------------------------
//MAPTORIUM interfaces
//----------------------------------------------------------------------------------------------------------------------
import type { iGenJobConfig, iJobConfig, iJobList, iJobStat } from 'src/interface';
//----------------------------------------------------------------------------------------------------------------------
//MAPTORIUM support functions
//----------------------------------------------------------------------------------------------------------------------
import { formatBytes, secondsToHms } from 'src/helpers/formaters';
//----------------------------------------------------------------------------------------------------------------------
//SOCKET.IO for realtime comunication
//----------------------------------------------------------------------------------------------------------------------
import socket from './Socket';
import { useAuthStore } from 'src/stores/auth';
//----------------------------------------------------------------------------------------------------------------------
//MAPTORIUM class to handle JobManager events and rendering
//----------------------------------------------------------------------------------------------------------------------
class MAPTORIUMJOBMANAGER {
  private _jobsList: Ref<Array<iJobList>> = ref([]);
  private _jobsStat: { [id: string]: Ref<iJobStat> } = {};
  private _socket = socket;
  private _show: Ref<boolean> = ref(false);
  constructor() {
    // The server starts the next job by itself and drops a job when it is done.
    this._socket.on('job.start', () => void this.List());
    this._socket.on('job.end', () => void this.List());
    //When need update job stat
    this._socket.on('stat.job', (data: { ID: string; stat: iJobStat }) => {
      if (this._jobsStat[data.ID]) {
        const etaTime = Math.floor(
          (data.stat.time / (data.stat.total - data.stat.queue)) * data.stat.queue,
        );
        const jobStat = this._jobsStat[data.ID];
        if (jobStat) {
          jobStat.value = {
            ...data.stat,
            progress:
              Math.floor(((data.stat.total - data.stat.queue) / data.stat.total) * 1000) / 10,
            sizeFormated: formatBytes(data.stat.size),
            timeFormated: secondsToHms(data.stat.time),
            timeETA: secondsToHms(etaTime),
            processed: data.stat.total - data.stat.queue,
          };
        }
      }
    });
  }
  /**
   * Start/Stop job according current status
   * @param jobID - Job ID
   */
  public async Toggle(jobID: string): Promise<void> {
    for (let index = 0; index < this._jobsList.value.length; index++) {
      const item = this._jobsList.value[index];
      if (!item) continue;
      if (item.ID == jobID) {
        if (item.running) {
          if (await this.Stop(jobID)) {
            const job = this._jobsList.value[index];
            if (job) job.running = false;
          }
        } else {
          if (await this.Start(jobID)) {
            const job = this._jobsList.value[index];
            if (job) job.running = true;
          }
        }
      }
    }
  }
  /**
   * Start job by ID
   * @param jobID - Job ID
   * @returns true if job was started, false in case of any error
   */
  public async Start(jobID: string): Promise<boolean> {
    return await requestByKeyPath<boolean>('job.start', jobID, {}, 'get', true);
  }
  /**
   * Stop job by ID
   * @param jobID  - Job ID
   * @returns true if job was stopped, false in case of any error
   */
  public async Stop(jobID: string): Promise<boolean> {
    return await requestByKeyPath<boolean>('job.stop', jobID, {}, 'get', true);
  }
  public get stat() {
    return this._jobsStat;
  }
  /**
   * Update Jobs list
   */
  public async List() {
    if (!useAuthStore().isAdmin) return;
    const jobsList = (await request('job.list', {}, 'get')) as Array<iJobList> | false;
    if (Array.isArray(jobsList)) {
      jobsList.forEach((item) => {
        // Keep the progress of jobs already shown until their next update.
        if (this._jobsStat[item.ID]) return;
        this._jobsStat[item.ID] = ref({
          download: 0,
          error: 0,
          empty: 0,
          size: 0,
          skip: 0,
          time: 0,
          total: 0,
          queue: 0,
          progress: 0,
          sizeFormated: '0kB',
          timeFormated: '0m 0s',
          timeETA: '0m 0s',
          processed: 0,
        });
      });
      this._jobsList.value = jobsList;
    }
  }

  public async Add(data: iJobConfig): Promise<void> {
    if (await request('job.download', data, 'post', true)) {
      await this.List();
    }
  }

  public async AddGen(data: iGenJobConfig): Promise<void> {
    if (await request('job.generate', data, 'post', true)) {
      await this.List();
    }
  }

  public async Up(jobID: string): Promise<void> {
    if (await requestByKeyPath('job.up', jobID, {}, 'get', true)) {
      await this.List();
    }
  }

  public async Delete(jobID: string): Promise<void> {
    if (await requestByKeyPath('job.delete', jobID, {}, 'get', true)) {
      await this.List();
    }
  }

  public async Down(jobID: string): Promise<void> {
    if (await requestByKeyPath('job.down', jobID, {}, 'get', true)) {
      await this.List();
    }
  }

  /**
   * Return jobs list to be readonly
   */
  public get jobs() {
    return this._jobsList;
  }

  public get show() {
    return this._show;
  }
}
//----------------------------------------------------------------------------------------------------------------------
//INIT new MAPTORIUM JobManager class
//----------------------------------------------------------------------------------------------------------------------
const JobManager = new MAPTORIUMJOBMANAGER();
//----------------------------------------------------------------------------------------------------------------------
//EXPORT new MAPTORIUM JobManager class
//----------------------------------------------------------------------------------------------------------------------
export default JobManager;
