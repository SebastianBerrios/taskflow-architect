variable "name" {
  description = "Prefix of every resource."
  type        = string
  default     = "taskflow"
}

variable "region" {
  type    = string
  default = "us-east-1"
}

variable "image_tag" {
  description = "Tag of the API and worker images to run (the Git commit SHA)."
  type        = string
  default     = "latest"
}

variable "api_desired_count" {
  description = "API tasks at rest; autoscaling adds more under load."
  type        = number
  default     = 2
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "multi_az" {
  description = "Standby database in a second zone. Roughly doubles the database cost."
  type        = bool
  default     = false
}

variable "deletion_protection" {
  description = "Stops an accidental destroy from deleting the database."
  type        = bool
  default     = true
}

variable "broker_instance_type" {
  description = "Amazon MQ only offers RabbitMQ 4 on the m7g family."
  type        = string
  default     = "mq.m7g.medium"
}

variable "alarm_email" {
  description = "Receives the CloudWatch alarms. Empty: no subscription."
  type        = string
  default     = ""
}

variable "github_repository" {
  description = "owner/name allowed to deploy from its main branch. Empty: no deploy role."
  type        = string
  default     = ""
}
